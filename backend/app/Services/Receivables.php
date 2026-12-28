<?php

namespace App\Services;

use App\Models\Sale;
use Illuminate\Database\Query\Builder;

/**
 * Creances clients par anciennete (FINANCIAL_BUSINESS_RULES, section 7). Le retard se compte depuis l'echeance ;
 * une vente a credit sans echeance est due des le jour de la vente.
 */
class Receivables
{
    private const BUCKETS = [
        'not_due' => '<= 0',
        'days_30' => 'between 1 and 30',
        'days_60' => 'between 31 and 60',
        'days_90' => 'between 61 and 90',
        'older' => '> 90',
    ];

    /** Les clients qui doivent le plus d'abord. */
    public function perCustomer(string $today): Builder
    {
        return $this->unpaid($today)
            ->join('customers', 'customers.id', '=', 'sales.customer_id')
            ->groupBy('sales.customer_id', 'customers.code', 'customers.name', 'customers.phone', 'customers.email')
            ->selectRaw('sales.customer_id, customers.code, customers.name, customers.phone, customers.email, count(*) as sales_count, min(coalesce(due_date, sale_date)) as oldest_on')
            ->orderByDesc('total')->orderBy('sales.customer_id');
    }

    public function totals(string $today): object
    {
        return $this->unpaid($today)->first();
    }

    /** @return array<string, string> */
    public static function amounts(object $row): array
    {
        $amounts = [];

        foreach (['total', ...array_keys(self::BUCKETS)] as $name) {
            $amounts[$name] = $row->{$name};
        }

        return $amounts;
    }

    private function unpaid(string $today): Builder
    {
        $query = Sale::committed()->whereNotNull('sales.customer_id')->where('balance_due', '>', 0)->toBase()
            ->selectRaw('coalesce(sum(balance_due), 0)::numeric(18, 6) as total');

        foreach (self::BUCKETS as $name => $condition) {
            $query->selectRaw("coalesce(sum(balance_due) filter (where ?::date - coalesce(due_date, sale_date) {$condition}), 0)::numeric(18, 6) as {$name}", [$today]);
        }

        return $query;
    }
}
