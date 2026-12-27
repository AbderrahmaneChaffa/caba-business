<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\ExpenseAllocation;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Trip;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Repartit les depenses entre les lignes d'achat (FINANCIAL_BUSINESS_RULES, section 3), puis fait
 * recalculer leur cout de revient.
 *
 * Les parts suivent les achats : un article ajoute, modifie ou annule, et toutes les depenses concernees
 * sont repartagees dans la meme transaction. Une depense impossible a repartir garde la raison dans
 * « allocation_issue » et apparait a part ; elle n'est jamais partagee sur une base incomplete.
 */
class CostUpdater
{
    public function __construct(private readonly LandedCostRecorder $landedCosts)
    {
    }

    /**
     * A appeler dans la transaction qui modifie une depense ou un achat, une fois ceux-ci enregistres.
     *
     * @param  array<array-key, ?string>  $trips
     * @param  array<array-key, ?string>  $purchases
     * @param  ?string  $expense  depense modifiee, qui peut n'etre plus rattachee a rien
     */
    public function refresh(array $trips, array $purchases = [], ?string $expense = null): void
    {
        $this->lockTrips(...$trips);

        $expenses = Expense::where(fn (Builder $query) => $query->whereIn('trip_id', array_filter($trips))->orWhereIn('purchase_id', array_filter($purchases))->orWhere('id', $expense))
            ->orderBy('id')->lockForUpdate()->get();
        $items = [];

        foreach ($expenses as $expense) {
            $scope = $expense->purchase_id ?? $expense->trip_id;
            $this->store($expense, $items[$scope] ??= $this->items($expense));
        }
        $this->landedCosts->record(array_values(array_filter($trips)), array_values(array_filter($purchases)));
    }

    /**
     * Deux ecritures simultanees sur un meme voyage se suivent, et la seconde voit la premiere.
     * Ordre des verrous dans tout le module : achat, voyage, depenses.
     */
    public function lockTrips(?string ...$trips): void
    {
        // « no key » : compatible avec le verrou que pose l'ajout d'une ligne rattachee au voyage
        Trip::withTrashed()->whereIn('id', array_filter($trips))->orderBy('id')->lock('for no key update')->get(['id']);
    }

    /** Un poids ou un volume enfin renseigne debloque les depenses qui l'attendaient. */
    public function productMeasured(Product $product): void
    {
        $purchases = Purchase::whereHas('items', fn (Builder $query) => $query->where('product_id', $product->id))->get(['id', 'trip_id']);

        $waiting = Expense::whereIn('allocation_issue', ['missing_weight', 'missing_volume'])
            ->where(fn (Builder $query) => $query->whereIn('trip_id', $purchases->pluck('trip_id')->filter())->orWhereIn('purchase_id', $purchases->modelKeys()))
            ->get(['trip_id', 'purchase_id']);

        if ($waiting->isNotEmpty()) {
            $this->refresh($waiting->pluck('trip_id')->all(), $waiting->pluck('purchase_id')->all());
        }
    }

    /**
     * Part de chaque ligne, ou raison pour laquelle elle ne peut pas etre calculee.
     *
     * @param  Collection<string, PurchaseItem>|null  $items
     * @return array{issue: ?string, products: list<string>, parts: array<string, array{basis: BigDecimal, amount: BigDecimal}>}
     */
    public function plan(Expense $expense, ?Collection $items = null): array
    {
        $result = fn (?string $issue, array $products = [], array $parts = []) => ['issue' => $issue, 'products' => $products, 'parts' => $parts];
        $method = $expense->allocation_type;

        if ($method === 'none') {
            return $result(null);
        }

        $items ??= $this->items($expense);

        if ($items->isEmpty()) {
            return $result('no_purchase');
        }
        if (in_array($method, ['proportional_weight', 'proportional_volume'], true)) {
            $measure = Str::after($method, 'proportional_');
            $missing = $items->filter(fn (PurchaseItem $item) => BigDecimal::of($item->product->{$measure} ?? 0)->isZero());

            if ($missing->isNotEmpty()) {
                return $result("missing_{$measure}", $missing->pluck('product.name')->unique()->values()->all());
            }
            $weights = $items->map(fn (PurchaseItem $item) => BigDecimal::of($item->quantity_base)->multipliedBy($item->product->{$measure}))->all();
        } elseif ($method === 'manual') {
            $rules = $expense->allocation_rules ?? [];
            $weights = $items->map(fn (PurchaseItem $item) => BigDecimal::of($rules[$item->id] ?? 0))->all();

            // Une ligne retiree de l'achat, ou un montant corrige : les parts saisies ne font plus le compte
            if (!$this->sum($weights)->isEqualTo($expense->amount)) {
                return $result('manual_outdated');
            }
        } else {
            $weights = $items->map(fn (PurchaseItem $item) => BigDecimal::of($method === 'proportional_quantity' ? $item->quantity_base : $item->line_total_dzd))->all();
            if ($this->sum($weights)->isZero()) {
                $weights = $items->map(fn (PurchaseItem $item) => BigDecimal::of($item->quantity_base))->all();
            }
        }

        $amounts = Allocator::split(BigDecimal::of($expense->amount_dzd), $weights);

        return $result(null, [], collect($weights)->map(fn (BigDecimal $weight, string $id) => ['basis' => $weight, 'amount' => $amounts[$id]])->all());
    }

    /**
     * Lignes qui portent la depense : celles de son achat, ou de tous les achats engages du voyage.
     *
     * @return Collection<string, PurchaseItem>
     */
    public function items(Expense $expense): Collection
    {
        return PurchaseItem::with('product')
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')->select('purchase_items.*')
            ->whereNull('purchases.deleted_at')->whereIn('purchases.status', Purchase::COMMITTED)
            ->when(
                $expense->purchase_id,
                fn ($query, $id) => $query->where('purchases.id', $id),
                fn ($query) => $query->where('purchases.trip_id', $expense->trip_id),
            )
            // Toujours le meme ordre : le reste d'arrondi va donc toujours a la meme ligne
            ->orderBy('purchases.order_date')->orderBy('purchases.code')->orderBy('purchase_items.sort_order')->orderBy('purchase_items.id')
            ->get()->keyBy('id');
    }

    /** @param  Collection<string, PurchaseItem>  $items */
    private function store(Expense $expense, Collection $items): void
    {
        // Une depense en attente, refusee ou annulee ne pese sur aucun produit
        $plan = $expense->status === 'approved' ? $this->plan($expense, $items) : ['issue' => null, 'parts' => []];
        $rows = [];

        foreach ($plan['parts'] as $id => ['basis' => $basis, 'amount' => $amount]) {
            $rows[$id] = [
                'basis' => (string) $basis->toScale(6, RoundingMode::HalfEven),
                'allocated_amount' => (string) $amount,
                'allocation_percentage' => BigDecimal::of($expense->amount_dzd)->isZero()
                    ? '0.000000'
                    : (string) $amount->multipliedBy(100)->dividedBy($expense->amount_dzd, 6, RoundingMode::HalfEven),
            ];
        }

        $current = $expense->allocations()->get()->keyBy('purchase_item_id')->map->only(['basis', 'allocated_amount', 'allocation_percentage'])->all();
        if ($rows != $current) {
            $expense->allocations()->delete();
            foreach (array_chunk($rows, 500, true) as $chunk) {
                ExpenseAllocation::insert(array_map(fn (string $id, array $row) => [
                    'id' => (string) Str::uuid(),
                    'workspace_id' => $expense->workspace_id,
                    'expense_id' => $expense->id,
                    'purchase_item_id' => $id,
                    ...$row,
                    'created_at' => now(),
                    'updated_at' => now(),
                ], array_keys($chunk), $chunk));
            }
        }
        if ($expense->allocation_issue !== $plan['issue']) {
            // Consequence d'une autre ecriture, deja au journal : rien a y ajouter
            Expense::whereKey($expense->id)->toBase()->update(['allocation_issue' => $plan['issue']]);
        }
    }

    /** @param  array<array-key, BigDecimal>  $values */
    private function sum(array $values): BigDecimal
    {
        return array_reduce($values, fn (BigDecimal $sum, BigDecimal $value) => $sum->plus($value), BigDecimal::zero());
    }
}
