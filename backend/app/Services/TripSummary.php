<?php

namespace App\Services;

use App\Models\Trip;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Bilan d'un voyage en dinars, calcule a la lecture depuis les operations : aucun total recopie ne
 * peut donc diverger. Les brouillons, les depenses en attente et les annulations ne comptent pas.
 */
class TripSummary
{
    /** @return array<string, mixed> */
    public function of(Trip $trip): array
    {
        $purchases = $trip->purchases()->committed()->toBase()
            ->selectRaw('count(*) as count, coalesce(sum(total_amount_dzd), 0) as total, coalesce(sum(balance_due_dzd), 0) as balance')->first();

        $expenses = $trip->expenses()->toBase()->selectRaw("
            count(*) filter (where status = 'approved') as count,
            coalesce(sum(amount_dzd) filter (where status = 'approved'), 0) as total,
            coalesce(sum(amount_dzd) filter (where status = 'submitted'), 0) as pending,
            coalesce(sum(amount_dzd) filter (where status = 'approved' and allocation_issue is not null), 0) as unallocated")->first();

        $budget = BigDecimal::of($trip->budget_amount);
        $spent = BigDecimal::of($purchases->total)->plus($expenses->total);

        return [
            'budget_dzd' => (string) $budget,
            'purchases' => [
                'count' => $purchases->count,
                'total_dzd' => $purchases->total,
                'balance_due_dzd' => $purchases->balance,
            ],
            'expenses' => [
                'count' => $expenses->count,
                'total_dzd' => $expenses->total,
                'pending_dzd' => $expenses->pending,
                'unallocated_dzd' => $expenses->unallocated,
                'by_category' => $trip->expenses()->approved()->toBase()->groupBy('expense_category_id')->orderBy('expense_category_id')
                    ->selectRaw('expense_category_id, sum(amount_dzd) as total_dzd')->get(),
            ],
            'spent_dzd' => (string) $spent,
            'remaining_dzd' => (string) $budget->minus($spent),
            // Sans budget, il n'y a pas de pourcentage a montrer
            'used_percent' => $budget->isZero() ? null : (string) $spent->multipliedBy(100)->dividedBy($budget, 2, RoundingMode::HalfEven),
        ];
    }
}
