<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\Unit;
use App\Models\User;
use App\Support\CurrentWorkspace;
use App\Support\Margin;
use App\Support\PriceSettings;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Prix conseilles, et prix decides par l'entreprise. Le conseil ne change jamais un prix : une personne le
 * reprend, ou en saisit un autre.
 */
class PriceAdvisor
{
    public function __construct(private readonly ProductCosts $costs, private readonly UnitConverter $units)
    {
    }

    /**
     * @param  array{variant_id?: ?string, basis?: ?string, unit_cost?: ?string, margin?: ?string, rounding?: ?string}  $asked
     * @return array<string, mixed>
     */
    public function advise(Product $product, array $asked): array
    {
        $variant = $asked['variant_id'] ?? null;
        $settings = PriceSettings::get();
        $costs = $this->costs->of($product->id, $variant);
        $basis = $asked['basis'] ?? ($costs['latest'] ? 'latest' : 'average');
        $cost = $basis === 'custom' ? ($asked['unit_cost'] ?? null) : ($costs[$basis]['unit_cost_dzd'] ?? null);
        $margin = $asked['margin'] ?? $settings['target_margin'];
        $rounding = $asked['rounding'] ?? $settings['rounding'];
        $sold = $this->soldIn($product);
        $current = ProductPrice::of($product->id, $variant)->current()->with('createdBy')->get()->keyBy('unit_id');
        // La marge demandee s'ajoute aux paliers habituels, a sa place
        $margins = collect([...PriceCalculator::MARGINS, $margin])->sortBy(fn (string $value) => (float) $value)->unique(fn (string $value) => (string) BigDecimal::of($value)->strippedOfTrailingZeros());

        return [
            'costs' => $costs,
            'basis' => $basis,
            'unit_cost_dzd' => $cost,
            'margin' => $margin,
            'rounding' => $rounding,
            'settings' => $settings,
            'units' => $sold->map(fn (array $row) => [
                'unit_id' => $row['unit']->id,
                'factor' => (string) $row['factor'],
                'price' => $current->get($row['unit']->id)?->price,
                'set_at' => $current->get($row['unit']->id)?->created_at,
                'set_by' => $current->get($row['unit']->id)?->createdBy?->name,
                // Ce que rapporte le prix en vigueur, au cout choisi
                ...($cost !== null && $current->has($row['unit']->id) ? Margin::of($current[$row['unit']->id]->price, $this->times($cost, $row['factor'])) : []),
            ])->values(),
            'tiers' => $cost === null || BigDecimal::of($cost)->isZero() ? [] : $margins->map(fn (string $tier) => [
                'margin' => $tier,
                'is_target' => BigDecimal::of($tier)->isEqualTo($margin),
                'prices' => $sold->map(function (array $row) use ($cost, $tier, $rounding) {
                    $total = $this->times($cost, $row['factor']);
                    $exact = PriceCalculator::exact($total, $tier);
                    $price = PriceCalculator::round($exact, $rounding);

                    return ['unit_id' => $row['unit']->id, 'exact' => (string) $exact, 'price' => (string) $price, ...Margin::of($price, $total)];
                })->values(),
            ])->values(),
        ];
    }

    /**
     * Enregistre les prix decides. Un prix vide est retire ; un prix inchange garde sa date.
     *
     * @param  array{variant_id?: ?string, unit_cost?: ?string, margin?: ?string, rounding?: ?string, prices: list<array{unit_id: string, price: ?string}>}  $data
     */
    public function decide(Product $product, array $data, User $user): void
    {
        DB::transaction(function () use ($product, $data, $user) {
            Product::whereKey($product->id)->lock('for no key update')->first(['id']);
            $variant = $data['variant_id'] ?? null;
            $units = $this->soldIn($product)->keyBy(fn (array $row) => $row['unit']->id);
            $current = ProductPrice::of($product->id, $variant)->current()->get()->keyBy('unit_id');

            foreach ($data['prices'] as $index => ['unit_id' => $unit, 'price' => $price]) {
                if ($price !== null && !$units->has($unit)) {
                    throw ValidationException::withMessages(["prices.{$index}.price" => __('validation.packaging_required')]);
                }
                $old = $current->get($unit);

                if ($old && $price !== null && BigDecimal::of($old->price)->isEqualTo($price)) {
                    continue;
                }
                $old?->update(['ended_at' => now()]);

                if ($price !== null) {
                    ProductPrice::create([
                        'product_id' => $product->id, 'variant_id' => $variant, 'unit_id' => $unit, 'price' => $price,
                        'unit_cost_dzd' => $data['unit_cost'] ?? null, 'target_margin' => $data['margin'] ?? null, 'rounding' => $data['rounding'] ?? null,
                        'created_by' => $user->id,
                    ]);
                }
            }
        }, 3);
    }

    /**
     * Prix en vigueur d'un article, par unite. Une variante sans aucun prix a elle prend ceux de son produit.
     *
     * @return Collection<int, array{unit_id: string, price: string}>
     */
    public function current(string $product, ?string $variant): Collection
    {
        $prices = fn (?string $variant) => ProductPrice::of($product, $variant)->current()->get()->map(fn (ProductPrice $price) => $price->only(['unit_id', 'price']));
        $own = $prices($variant);

        return $own->isEmpty() && $variant ? $prices(null) : $own;
    }

    /**
     * Articles a vendre avec leur cout, leur prix par unite de base et la marge qu'il laisse. Le cout est celui
     * du dernier arrivage, a defaut la moyenne du stock. Vendu au carton moins cher qu'a la piece, c'est le
     * prix le plus bas qui compte.
     */
    public function list(): Builder
    {
        $workspace = CurrentWorkspace::id();
        $items = DB::table('products')->leftJoin('product_variants', fn ($join) => $join->on('product_variants.product_id', '=', 'products.id')
            ->whereNull('product_variants.deleted_at')->where('product_variants.is_active', true))
            ->where('products.workspace_id', $workspace)->whereNull('products.deleted_at')
            ->where('products.is_active', true)->where('products.is_sellable', true)
            ->select(['products.id as product_id', 'product_variants.id as variant_id', 'products.code', 'products.name', 'products.name_fr', 'products.name_ar', 'products.base_unit_id', 'product_variants.name as variant_name', 'product_variants.code as variant_code']);
        $query = $this->costs->join(DB::query()->fromSub($items, 'items'))->leftJoinLateral($this->prices(), 'priced')
            ->select(['items.*', 'latest.latest_cost', 'latest.latest_is_estimated', 'stock.average_cost', 'stock.stock_quantity', 'priced.prices'])
            ->selectRaw('coalesce(latest.latest_cost, stock.average_cost) as unit_cost_dzd, round(priced.base_price, 6) as base_price')
            ->selectRaw('round((priced.base_price - coalesce(latest.latest_cost, stock.average_cost)) * 100 / nullif(priced.base_price, 0), 6) as margin_percentage');

        return DB::query()->fromSub($query, 'articles');
    }

    /**
     * Prix en vigueur de la ligne « items » (product_id, variant_id, base_unit_id) d'une requete : « base_price »,
     * le plus bas une fois ramene a l'unite de base, et « prices », un par unite.
     */
    public function prices(): Builder
    {
        $factor = 'case when product_prices.unit_id = items.base_unit_id then 1
            else coalesce(product_packagings.quantity, units.base_factor / nullif(base.base_factor, 0)) end';

        return DB::table('product_prices')->join('units', 'units.id', '=', 'product_prices.unit_id')
            ->join('units as base', fn ($join) => $join->whereRaw('base.id = items.base_unit_id'))
            ->leftJoin('product_packagings', fn ($join) => $join->on('product_packagings.product_id', '=', 'product_prices.product_id')->on('product_packagings.unit_id', '=', 'product_prices.unit_id'))
            ->where('product_prices.workspace_id', CurrentWorkspace::id())->whereNull('product_prices.ended_at')->whereRaw('product_prices.product_id = items.product_id')
            ->whereRaw('product_prices.variant_id is not distinct from (select own.variant_id from product_prices own where own.product_id = items.product_id
                and own.ended_at is null and (own.variant_id = items.variant_id or own.variant_id is null) order by own.variant_id nulls last limit 1)')
            ->selectRaw("min(product_prices.price / ({$factor})) as base_price")
            ->selectRaw("json_agg(json_build_object('unit_id', units.id, 'symbol', units.symbol, 'price', product_prices.price::text) order by {$factor}) as prices");
    }

    /** @return Collection<int, array{unit: Unit, factor: BigDecimal}> unites de vente, de la plus petite a la plus grande */
    private function soldIn(Product $product): Collection
    {
        $product->loadMissing(['baseUnit', 'packagings.unit', 'saleUnit', 'purchaseUnit']);

        return collect([$product->baseUnit, ...$product->packagings->pluck('unit'), $product->saleUnit, $product->purchaseUnit])->filter()->unique('id')
            ->map(fn (Unit $unit) => ['unit' => $unit, 'factor' => $this->units->factor($product, $unit)?->toScale(UnitConverter::SCALE, RoundingMode::HalfEven)])
            ->filter(fn (array $row) => $row['factor']?->isPositive())
            ->sortBy(fn (array $row) => (float) (string) $row['factor'])->values();
    }

    private function times(string $cost, BigDecimal $factor): BigDecimal
    {
        return BigDecimal::of($cost)->multipliedBy($factor)->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);
    }
}
