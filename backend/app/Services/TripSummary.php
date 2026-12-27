<?php

namespace App\Services;

use App\Models\Trip;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Bilan d'un voyage en dinars, calcule a la lecture depuis les operations : aucun total recopie ne
 * peut donc diverger. Les brouillons et les annulations ne comptent pas.
 */
class TripSummary
{
    /** @return array<string, mixed> */
    public function of(Trip $trip): array
    {
        $purchases = $trip->purchases()->committed()->toBase()
            ->selectRaw('count(*) as count, coalesce(sum(total_amount_dzd), 0) as total, coalesce(sum(balance_due_dzd), 0) as balance')->first();

        $budget = BigDecimal::of($trip->budget_amount);
        $spent = BigDecimal::of($purchases->total);

        return [
            'budget_dzd' => (string) $budget,
            'purchases' => [
                'count' => $purchases->count,
                'total_dzd' => $purchases->total,
                'balance_due_dzd' => $purchases->balance,
            ],
            'spent_dzd' => (string) $spent,
            'remaining_dzd' => (string) $budget->minus($spent),
            // Sans budget, il n'y a pas de pourcentage a montrer
            'used_percent' => $budget->isZero() ? null : (string) $spent->multipliedBy(100)->dividedBy($budget, 2, RoundingMode::HalfEven),
        ];
    }
}
