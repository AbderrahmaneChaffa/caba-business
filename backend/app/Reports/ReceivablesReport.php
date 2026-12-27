<?php

namespace App\Reports;

use App\Models\Role;
use App\Models\Sale;
use Illuminate\Database\Query\Builder;

/** Ce que doivent les clients aujourd'hui, selon leur retard. Meme regle que la page des creances. */
class ReceivablesReport extends Report
{
    public const SECTION = 'situation';
    public const GROUPS = ['customer'];
    public const HAS_PERIOD = false;

    /** Tranches de retard, en jours */
    private const LATE = ['not_due' => '<= 0', 'late_30' => 'between 1 and 30', 'late_60' => 'between 31 and 60', 'late_90' => 'between 61 and 90', 'late_more' => '> 90'];

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_sales') || $role->hasPermissionTo('manage_customers');
    }

    public function chart(Criteria $criteria): array
    {
        return ['balance'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('customer'), Column::text('phone'), Column::detail('due_date', 'date'), Column::detail('days_late', 'days'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        $late = fn (string $name, string $condition) => Column::custom($name, 'money', $sql = "coalesce(sum(balance) filter (where days {$condition}), 0)::numeric(24, 6)", $sql);

        return [
            Column::money('balance'),
            ...($criteria->isDetailed() ? [] : array_map($late, array_keys(self::LATE), self::LATE)),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $days = '?::date - coalesce(sales.due_date, sales.sale_date)';

        return $this->own('sales')->whereNull('sales.deleted_at')->whereIn('sales.status', Sale::COMMITTED)->where('sales.balance_due', '>', 0)
            ->join('customers', 'customers.id', '=', 'sales.customer_id')
            ->select([
                'sales.id as operation_id', 'sales.id as record_id', 'sales.sale_date as date', 'sales.code', 'sales.customer_id', 'customers.name as customer', 'customers.phone',
                'sales.due_date', 'sales.balance_due as balance',
            ])
            ->selectRaw("'sale' as record_type, {$days} as days, greatest({$days}, 0) as days_late", [$criteria->today, $criteria->today]);
    }
}
