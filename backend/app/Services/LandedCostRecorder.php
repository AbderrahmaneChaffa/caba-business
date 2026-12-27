<?php

namespace App\Services;

use App\Models\ExpenseAllocation;
use App\Models\LandedCost;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Auth;

/**
 * Cout de revient de chaque ligne d'achat (FINANCIAL_BUSINESS_RULES, section 4) :
 * valeur de la ligne en dinars + parts des depenses. Une nouvelle version n'est ecrite que si un
 * chiffre a change.
 */
class LandedCostRecorder
{
    public function __construct(private readonly StockLedger $stock)
    {
    }

    /**
     * @param  list<string>  $trips
     * @param  list<string>  $purchases
     */
    public function record(array $trips, array $purchases): void
    {
        $scope = fn (Builder $query) => $query->withTrashed()->where(fn (Builder $query) => $query->whereIn('trip_id', $trips)->orWhereIn('purchases.id', $purchases));

        $changed = PurchaseItem::whereHas('purchase', $scope)->with(['purchase', 'allocations.expense', 'landedCost'])->orderBy('id')->get()
            ->filter(fn (PurchaseItem $item) => $this->recordItem($item));
        // Une depense tardive ne touche que les pieces encore en stock
        $this->stock->revalue($changed);
    }

    /** @return bool vrai si le cout par piece a pu changer */
    private function recordItem(PurchaseItem $item): bool
    {
        $current = $item->landedCost;

        // Brouillon ou achat annule : plus de cout en vigueur, les versions passees restent
        if ($item->purchase->trashed() || !in_array($item->purchase->status, Purchase::COMMITTED, true)) {
            $current?->update(['is_current' => false]);
            $this->copyToItem($item, null, null);

            return false;
        }

        $cost = $this->calculate($item);
        if ($current && !array_diff_assoc(array_map(json_encode(...), $cost), array_map(json_encode(...), $current->only(array_keys($cost))))) {
            return false;
        }

        $current?->update(['is_current' => false]);
        LandedCost::create([
            ...$cost,
            'purchase_id' => $item->purchase_id,
            'purchase_item_id' => $item->id,
            'version' => 1 + (int) LandedCost::where('purchase_item_id', $item->id)->max('version'),
            'is_current' => true,
            'calculated_at' => now(),
            'calculated_by' => Auth::id(),
        ]);
        $this->copyToItem($item, $cost['landed_cost_per_unit'], $cost['landed_cost_per_unit_dzd']);

        return true;
    }

    /** @return array<string, mixed> */
    private function calculate(PurchaseItem $item): array
    {
        $parts = $item->allocations->sortBy('expense.code');
        $expenses = $parts->reduce(fn (BigDecimal $sum, ExpenseAllocation $part) => $sum->plus($part->allocated_amount), BigDecimal::zero()->toScale(6));
        $total = $expenses->plus($item->line_total_dzd);
        $perUnit = fn (BigDecimal|string $divisor) => (string) $total->dividedBy($divisor, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);

        return [
            'product_cost' => $item->line_total_dzd,
            'expenses_total' => (string) $expenses,
            'total_landed_cost' => (string) $total,
            'quantity_base' => $item->quantity_base,
            // Meme cout exprime dans la devise de l'achat, a son taux
            'landed_cost_per_unit' => $perUnit(BigDecimal::of($item->quantity_base)->multipliedBy($item->purchase->exchange_rate)),
            'landed_cost_per_unit_dzd' => $perUnit($item->quantity_base),
            'is_estimated' => $parts->contains(fn (ExpenseAllocation $part) => $part->expense->is_estimated),
            'allocation_details' => $parts->map(fn (ExpenseAllocation $part) => [
                'expense_id' => $part->expense_id,
                'code' => $part->expense->code,
                'expense_category_id' => $part->expense->expense_category_id,
                'amount_dzd' => $part->allocated_amount,
            ])->values()->all(),
        ];
    }

    /** Copie pour les listes et les calculs suivants. Hors journal : l'historique est dans les versions. */
    private function copyToItem(PurchaseItem $item, ?string $perUnit, ?string $perUnitDzd): void
    {
        $item->forceFill(['landed_cost_per_unit' => $perUnit, 'landed_cost_per_unit_dzd' => $perUnitDzd])->syncOriginal();
        PurchaseItem::whereKey($item->id)->toBase()->update(['landed_cost_per_unit' => $perUnit, 'landed_cost_per_unit_dzd' => $perUnitDzd]);
    }
}
