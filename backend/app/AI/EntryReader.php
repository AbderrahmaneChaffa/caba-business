<?php

namespace App\AI;

use App\Http\Resources\ProductResource;
use App\Models\Currency;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Trip;
use App\Models\Unit;
use App\Services\UnitConverter;
use Brick\Math\BigDecimal;
use Brick\Math\BigRational;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Throwable;

/**
 * Passe de ce que le modele a lu a un formulaire prerempli. Rien n'est enregistre, et rien de ce que dit le
 * modele n'est cru sur parole : chaque nombre, date, unite et nom est verifie, ce qui ne convient pas est
 * laisse vide, et « notices » dit ce que la personne doit regarder.
 */
class EntryReader
{
    /** Droit d'enregistrer ce qui est propose : sans lui, aucune fiche de l'espace n'est consultee. */
    private const CREATE = ['purchase' => 'create_purchases', 'expense' => 'create_expenses', 'sale' => 'create_sales'];
    private const ASK = [
        'customer_balance' => ['manage_customers', 'view_sales'],
        'product_stock' => ['view_inventory'],
        'product_price' => ['manage_landed_costs'],
        'trip_result' => ['manage_profitability'],
        'profit' => ['manage_profitability'],
        'expenses' => ['view_expenses'],
    ];

    /** @var list<array<string, mixed>> */
    private array $notices = [];
    private Role $role;

    public function __construct(private readonly NameMatcher $names, private readonly UnitConverter $converter)
    {
    }

    /**
     * @param  array<string, mixed>  $data  reponse du modele
     * @return array<string, mixed>
     */
    public function read(array $data, Role $role, string $today): array
    {
        $this->notices = [];
        $this->role = $role;
        $kind = $data['kind'] ?? null;

        if ($kind === 'question') {
            return $this->question($data, $today);
        }
        if (!isset(self::CREATE[$kind])) {
            return ['kind' => 'other'];
        }
        if (!$role->hasPermissionTo(self::CREATE[$kind])) {
            return ['kind' => $kind, 'allowed' => false];
        }
        $draft = match ($kind) {
            'purchase' => $this->purchase($data, $today),
            'expense' => $this->expense($data, $today),
            'sale' => $this->sale($data, $today),
        };
        if (($data['maybe_centimes'] ?? false) === true) {
            $this->notice('centimes');
        }

        return ['kind' => $kind, 'allowed' => true, 'draft' => $draft, 'notices' => $this->notices];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function purchase(array $data, string $today): array
    {
        $supplier = $this->find(['view_suppliers'], Supplier::where('is_active', true), $this->text($data, 'party'), ['name', 'trade_name']);
        $currency = $this->currency($data);
        $number = $this->text($data, 'invoice_number', 100);
        $items = $this->items($data, 'purchase_unit_id');
        $charges = $this->charges($data);
        $this->compareTotal($data, $items, $charges);

        if ($number && $this->role->hasPermissionTo('view_purchases')) {
            $known = Purchase::whereRaw('lower(supplier_invoice_number) = lower(?)', [$number])->where('status', '<>', 'cancelled')
                ->when($supplier['match'], fn ($query, $match) => $query->where('supplier_id', $match['id']))->first(['id', 'code']);
            $this->duplicate($known, 'purchases');
        }

        return [
            'supplier' => $supplier,
            'trip' => $this->trip($data),
            'order_date' => $this->date($data, 'date', $today),
            'expected_date' => $this->date($data, 'later_date'),
            'currency_id' => $currency?->id,
            'exchange_rate' => $currency?->is_base ? null : $this->number($data, 'exchange_rate'),
            'supplier_invoice_number' => $number,
            'items' => $items->map->draft->all(),
            ...$charges,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function expense(array $data, string $today): array
    {
        $currency = $this->currency($data);
        $number = $this->text($data, 'invoice_number', 100);

        if ($number && $this->role->hasPermissionTo('view_expenses')) {
            $vendor = $this->text($data, 'party');
            $known = Expense::whereRaw('lower(vendor_invoice_number) = lower(?)', [$number])->whereNotIn('status', ['cancelled', 'rejected'])
                ->when($vendor, fn ($query) => $query->whereRaw('(vendor is null or lower(vendor) = lower(?))', [$vendor]))->first(['id', 'code']);
            $this->duplicate($known, 'expenses');
        }

        return [
            'expense_category_id' => ExpenseCategory::where('is_active', true)->where('slug', $data['category'] ?? null)->value('id'),
            'expense_date' => $this->date($data, 'date', $today),
            'amount' => $this->number($data, 'total'),
            'currency_id' => $currency?->id,
            'exchange_rate' => $currency?->is_base ? null : $this->number($data, 'exchange_rate'),
            'vendor' => $this->text($data, 'party', 191),
            'vendor_invoice_number' => $number,
            'trip' => $this->trip($data),
        ];
    }

    /**
     * Les ventes se font en dinars, comme dans l'ecran de vente.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function sale(array $data, string $today): array
    {
        if ($currency = $this->currency($data)) {
            $currency->is_base || $this->notice('sale_currency', ['currency' => $currency->code]);
        }
        $items = $this->items($data, 'sale_unit_id');
        $charges = $this->charges($data);
        $this->compareTotal($data, $items, $charges);
        $paid = ['all' => 'full', 'part' => 'part', 'nothing' => 'none'][$data['paid'] ?? ''] ?? null;

        return [
            'customer' => $this->find(['manage_customers', 'view_sales'], Customer::where('is_active', true), $this->text($data, 'party'), ['name']),
            'sale_date' => $this->date($data, 'date', $today),
            'due_date' => $this->date($data, 'later_date'),
            'items' => $items->map->draft->all(),
            ...$charges,
            'received' => $paid,
            'received_amount' => $paid === 'part' ? $this->number($data, 'paid_amount') : null,
        ];
    }

    /**
     * Le modele ne repond a aucune question : il dit de quoi elle parle, et l'application affiche ses propres chiffres.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function question(array $data, string $today): array
    {
        $topic = $data['topic'] ?? null;

        if (!isset(self::ASK[$topic])) {
            return ['kind' => 'other'];
        }
        if (!$this->allowed(self::ASK[$topic])) {
            return ['kind' => 'question', 'topic' => $topic, 'allowed' => false];
        }
        $subject = $this->text($data, 'subject') ?? $this->text($data, 'trip') ?? $this->text($data, 'party');
        $from = $this->date($data, 'from');
        $to = $this->date($data, 'to', $today) ?? $today;

        return ['kind' => 'question', 'topic' => $topic, 'allowed' => true, ...match ($topic) {
            'customer_balance' => ['subject' => $this->names->find(Customer::query(), $subject, ['name'])],
            'product_stock', 'product_price' => ['subject' => $this->names->find(Product::where('is_active', true), $subject, ['name', 'name_fr', 'name_ar'])],
            'trip_result' => ['subject' => $this->names->find(Trip::where('status', '<>', 'cancelled'), $subject, ['name'])],
            default => ['from' => $from && $from <= $to ? $from : CarbonImmutable::parse($to)->startOfMonth()->toDateString(), 'to' => $to],
        }];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return Collection<int, object{draft: array<string, mixed>, total: ?BigRational}>
     */
    private function items(array $data, string $usualUnit): Collection
    {
        $units = Unit::where('is_active', true)->get()->keyBy('symbol');

        return collect(is_array($data['items'] ?? null) ? $data['items'] : [])->filter(fn (mixed $item) => is_array($item))->take(100)->values()
            ->map(fn (array $item) => $this->item($item, $units, $usualUnit));
    }

    /**
     * @param  array<string, mixed>  $item
     * @param  Collection<string, Unit>  $units
     * @return object{draft: array<string, mixed>, total: ?BigRational}
     */
    private function item(array $item, Collection $units, string $usualUnit): object
    {
        $heard = $this->text($item, 'name');
        $variantName = $this->text($item, 'variant');
        $active = $usualUnit === 'sale_unit_id' ? 'is_sellable' : 'is_purchasable';
        $found = $this->names->find(Product::where('is_active', true)->where($active, true), $heard, ['name', 'name_fr', 'name_ar']);
        // Fiches completes, comme les rend la recherche d'un produit : le formulaire en a besoin telles quelles
        $products = Product::with(['baseUnit', 'packagings.unit', 'variants' => fn ($query) => $query->where('is_active', true)])
            ->findMany(array_column([$found['match'] ?? [], ...$found['candidates']], 'id'))->keyBy('id');
        $product = $products->get($found['match']['id'] ?? '');
        $variant = $product && $product->variants->isNotEmpty()
            ? $this->names->find($product->variants()->where('is_active', true)->getQuery(), $variantName ?? $heard, ['name'], within: $variantName === null)['match']
            : null;

        $unit = $units->get($item['unit'] ?? '');
        $quantity = $this->number($item, 'quantity');
        $price = $this->number($item, 'price', zero: true);
        $basis = ['unit' => 'unit', 'piece' => 'base', 'whole_line' => 'total'][$item['price_for'] ?? ''] ?? 'unit';
        $factor = null;

        if ($product) {
            $said = $unit;
            $unit ??= $units->firstWhere('id', $product->{$usualUnit}) ?? $product->baseUnit;
            $factor = $this->converter->factor($product, $unit);

            if (!$factor) {
                $this->notice('unit_unusable', ['name' => $product->name, 'unit' => $said->symbol]);
                $unit = null;
            } elseif (($content = $this->number($item, 'pieces_per_unit')) && !$unit->is($product->baseUnit) && !$factor->isEqualTo($content)) {
                $this->notice('packaging_differs', ['name' => $product->name, 'unit' => $unit->symbol, 'said' => $content, 'known' => $this->plain($factor)]);
            }
            // Achete a la piece, « par piece » et « par unite » disent la meme chose
            $basis = $basis === 'base' && $unit?->is($product->baseUnit) ? 'unit' : $basis;
        }

        return (object) [
            'draft' => [
                'heard' => $heard,
                'candidates' => array_map(fn (array $row) => new ProductResource($products[$row['id']]), $found['candidates']),
                'product' => $product ? new ProductResource($product) : null,
                'variant_id' => $variant['id'] ?? null,
                'unit_id' => $unit?->id,
                'pieces_per_unit' => $this->number($item, 'pieces_per_unit'),
                'quantity' => $quantity,
                'unit_price' => $price,
                'price_basis' => $basis,
            ],
            'total' => match (true) {
                $price === null => null,
                $basis === 'total' => BigRational::of($price),
                $quantity === null || ($basis === 'base' && !$factor) => null,
                default => BigRational::of($price)->multipliedBy($quantity)->multipliedBy($basis === 'base' ? $factor : 1),
            },
        ];
    }

    /**
     * Une facture dont les lignes ne donnent pas le total imprime a sans doute ete mal lue.
     *
     * @param  array<string, mixed>  $data
     * @param  Collection<int, object{total: ?BigRational}>  $items
     * @param  array<string, ?string>  $charges
     */
    private function compareTotal(array $data, Collection $items, array $charges): void
    {
        $said = $this->number($data, 'total');

        if (!$said || $items->isEmpty() || $items->contains(fn (object $item) => $item->total === null)) {
            return;
        }
        $sum = $items->reduce(fn (BigRational $sum, object $item) => $sum->plus($item->total), BigRational::zero())
            ->plus($charges['shipping_cost'] ?? 0)->plus($charges['tax_amount'] ?? 0)->minus($charges['discount_amount'] ?? 0);

        // Un ecart d'arrondi d'un centime par ligne est normal sur une facture
        if ($sum->minus($said)->abs()->isGreaterThan(BigRational::of($items->count())->dividedBy(100))) {
            $this->notice('total_differs', ['said' => $said, 'known' => $this->plain($sum)]);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{discount_amount: ?string, shipping_cost: ?string, tax_amount: ?string}
     */
    private function charges(array $data): array
    {
        return ['discount_amount' => $this->number($data, 'discount'), 'shipping_cost' => $this->number($data, 'shipping'), 'tax_amount' => $this->number($data, 'tax')];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function trip(array $data): array
    {
        return $this->find(['view_trips'], Trip::where('status', '<>', 'cancelled'), $this->text($data, 'trip'), ['name']);
    }

    /**
     * Sans le droit de voir ces fiches, le nom entendu est rendu tel quel : rien n'indique si la fiche existe.
     *
     * @param  list<string>  $permissions  l'un d'eux suffit
     * @param  list<string>  $columns
     * @return array<string, mixed>
     */
    private function find(array $permissions, Builder $query, ?string $heard, array $columns): array
    {
        return $this->allowed($permissions)
            ? $this->names->find($query, $heard, $columns)
            : ['heard' => $heard, 'match' => null, 'candidates' => []];
    }

    /** @param  list<string>  $permissions */
    private function allowed(array $permissions): bool
    {
        return collect($permissions)->contains(fn (string $permission) => $this->role->hasPermissionTo($permission));
    }

    /** @param  array<string, mixed>  $data */
    private function currency(array $data): ?Currency
    {
        return is_string($data['currency'] ?? null) ? Currency::where('is_active', true)->where('code', $data['currency'])->first() : null;
    }

    private function duplicate(Purchase|Expense|null $known, string $page): void
    {
        $known && $this->notice('duplicate', ['label' => $known->code, 'page' => $page, 'id' => $known->id]);
    }

    /** @param  array<string, string>  $values */
    private function notice(string $code, array $values = []): void
    {
        $this->notices[] = ['code' => $code, ...$values];
    }

    /** @param  array<string, mixed>  $data */
    private function text(array $data, string $field, int $length = 100): ?string
    {
        $value = $data[$field] ?? null;
        $value = is_string($value) ? trim(preg_replace('/\s+/u', ' ', $value) ?? '') : '';

        return $value === '' || in_array(mb_strtolower($value), ['null', 'none', 'n/a'], true) ? null : mb_substr($value, 0, $length);
    }

    /**
     * Nombre positif, sous la forme exacte qu'attendent les formulaires. Toute autre ecriture est refusee.
     *
     * @param  array<string, mixed>  $data
     */
    private function number(array $data, string $field, bool $zero = false): ?string
    {
        $value = $data[$field] ?? null;
        $value = is_int($value) || is_float($value) ? (string) $value : (is_string($value) ? trim($value) : '');
        $value = strtr($value, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9', '٫' => '.']);

        if (!preg_match('/^\d{1,12}(\.\d{1,8})?$/', $value)) {
            return null;
        }
        $number = BigDecimal::of($value)->toScale(6, RoundingMode::HalfEven);

        return $number->isZero() && !$zero ? null : $this->plain($number->toBigRational());
    }

    private function plain(BigRational $number): string
    {
        return (string) $number->toScale(6, RoundingMode::HalfEven)->strippedOfTrailingZeros();
    }

    /**
     * Date reelle. Avec « $latest », une date plus tardive est ecartee : une operation passee ne peut pas etre a venir.
     *
     * @param  array<string, mixed>  $data
     */
    private function date(array $data, string $field, ?string $latest = null): ?string
    {
        $value = $data[$field] ?? null;

        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return null;
        }
        try {
            $date = CarbonImmutable::createFromFormat('!Y-m-d', $value);
        } catch (Throwable) {
            return null;
        }
        if ($date->toDateString() !== $value || $date->year < 2000 || $date->year > 2100) {
            return null;
        }
        if ($latest && $value > $latest) {
            $field === 'date' && $this->notice('future_date', ['date' => $value]);

            return null;
        }

        return $value;
    }
}
