<?php

namespace App\Services;

use App\Http\Resources\ExpenseCategoryResource;
use App\Http\Resources\ExpensePart;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\LandedCost;
use App\Models\Purchase;
use App\Models\Trip;
use Brick\Math\BigDecimal;
use Illuminate\Support\Collection;

/**
 * Cout de revient d'un achat ou d'un voyage, lu dans les versions en vigueur.
 */
class LandedCostReport
{
    /** @return array<string, mixed> */
    public function ofPurchase(Purchase $purchase): array
    {
        $expenses = Expense::where('purchase_id', $purchase->id)
            ->when($purchase->trip_id, fn ($query, $trip) => $query->orWhere(fn ($query) => $query->where('trip_id', $trip)->whereNull('purchase_id')))
            ->get();

        return $this->build(LandedCost::current()->where('purchase_id', $purchase->id)->get(), $expenses, $purchase->trip);
    }

    /** @return array<string, mixed> */
    public function ofTrip(Trip $trip): array
    {
        $costs = LandedCost::current()->whereIn('purchase_id', $trip->purchases()->select('id'))->get();
        $report = $this->build($costs, $trip->expenses()->get(), $trip);

        // Cout du voyage = cout de revient de ses achats + depenses qu'aucun produit ne porte
        $approved = $trip->expenses()->approved()->toBase()->sum('amount_dzd');
        $unallocated = BigDecimal::of($approved)->minus($report['expenses_dzd'])->toScale(6);

        return [
            ...$report,
            'not_carried_dzd' => (string) $unallocated,
            'trip_total_dzd' => (string) $unallocated->plus($report['total_dzd']),
        ];
    }

    /**
     * @param  Collection<int, LandedCost>  $costs
     * @param  Collection<int, Expense>  $expenses  toutes celles qui concernent ces achats
     * @return array<string, mixed>
     */
    private function build(Collection $costs, Collection $expenses, ?Trip $trip): array
    {
        $costs->load(['item.purchase.currency', 'item.product.baseUnit', 'item.variant']);
        $categories = ExpenseCategory::findMany($costs->pluck('allocation_details.*.expense_category_id')->flatten()->unique())->keyBy('id');
        $waiting = $expenses->where('status', 'submitted');
        $blocked = $expenses->where('status', 'approved')->whereNotNull('allocation_issue');

        return [
            // incomplet : des frais connus manquent encore ; estime : tous presents, certains approximatifs
            'status' => match (true) {
                $waiting->isNotEmpty() || $blocked->isNotEmpty() => 'incomplete',
                $costs->contains('is_estimated', true) => 'estimated',
                default => 'actual',
            },
            'trip_in_progress' => in_array($trip?->status, ['planned', 'in_progress'], true),
            'pending_dzd' => $this->sum($waiting, 'amount_dzd'),
            'unallocated_dzd' => $this->sum($blocked, 'amount_dzd'),
            'product_cost_dzd' => $this->sum($costs, 'product_cost'),
            'expenses_dzd' => $this->sum($costs, 'expenses_total'),
            'total_dzd' => $this->sum($costs, 'total_landed_cost'),
            'items' => $costs
                ->sortBy(fn (LandedCost $cost) => [$cost->item->purchase->order_date, $cost->item->purchase->code, $cost->item->sort_order])
                ->map(fn (LandedCost $cost) => [
                    ...ExpensePart::describe($cost->item),
                    'version' => $cost->version,
                    'is_estimated' => $cost->is_estimated,
                    'product_cost_dzd' => $cost->product_cost,
                    'expenses_dzd' => $cost->expenses_total,
                    'total_dzd' => $cost->total_landed_cost,
                    'unit_cost_dzd' => $cost->landed_cost_per_unit_dzd,
                    'unit_cost' => $cost->landed_cost_per_unit,
                    'currency' => $cost->item->purchase->currency->code,
                    'by_category' => collect($cost->allocation_details)->groupBy('expense_category_id')->map(fn (Collection $parts, string $id) => [
                        'category' => new ExpenseCategoryResource($categories[$id]),
                        'amount_dzd' => $this->sum($parts, 'amount_dzd'),
                    ])->values(),
                ])->values(),
        ];
    }

    private function sum(Collection $rows, string $column): string
    {
        return (string) $rows->reduce(fn (BigDecimal $sum, $row) => $sum->plus(data_get($row, $column)), BigDecimal::zero()->toScale(6));
    }
}
