<?php

namespace App\Reports;

use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Operations de change valides : ce que les devises ont coute, face au taux officiel quand il est connu. */
class ExchangeReport extends Report
{
    public const GROUPS = ['currency', 'month', 'trip'];

    public static function isFor(Role $role): bool
    {
        return collect(['manage_exchange_rates', 'view_purchases', 'view_expenses'])->contains(fn (string $permission) => $role->hasPermissionTo($permission));
    }

    public function chart(Criteria $criteria): array
    {
        return ['amount_dzd'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('trip'), Column::detail('paid_amount', 'number'), Column::text('paid_currency'),
            Column::detail('received_amount', 'number'), Column::text('currency'), Column::detail('effective_rate', 'rate'), Column::detail('official_rate', 'rate'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            // Des euros et des dollars ne s'additionnent pas
            ...($criteria->group === 'currency' ? [Column::quantity('received_amount'), Column::average('average_rate', 'rate', 'amount_dzd', 'received_amount')] : []),
            Column::money('amount_dzd'), Column::money('exchange_cost'),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return $this->own('currency_exchanges', 'exchanges')->whereNull('exchanges.cancelled_at')->whereBetween('exchanges.exchange_date', [$criteria->from, $criteria->to])
            ->join('currencies as paid', 'paid.id', '=', 'exchanges.paid_currency_id')->join('currencies as received', 'received.id', '=', 'exchanges.received_currency_id')
            ->leftJoin('trips', 'trips.id', '=', 'exchanges.trip_id')
            ->select([
                'exchanges.id as operation_id', 'exchanges.exchange_date as date', 'exchanges.code', 'exchanges.trip_id', 'trips.name as trip', 'exchanges.paid_amount', 'paid.code as paid_currency',
                'exchanges.received_amount', 'exchanges.received_currency_id as currency_id', 'received.code as currency', 'exchanges.effective_rate', 'exchanges.official_rate', 'exchanges.amount_dzd',
            ])
            ->selectRaw("'exchange' as record_type, exchanges.id as record_id, exchanges.amount_dzd - exchanges.received_amount * exchanges.official_rate as exchange_cost");
    }
}
