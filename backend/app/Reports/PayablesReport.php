<?php

namespace App\Reports;

use App\Models\Purchase;
use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Ce qui reste a payer aux fournisseurs. En dinars, au taux de l'achat : le taux du paiement n'est pas encore connu. */
class PayablesReport extends Report
{
    public const SECTION = 'situation';
    public const GROUPS = ['supplier'];
    public const HAS_PERIOD = false;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_purchases');
    }

    public function chart(Criteria $criteria): array
    {
        return ['balance'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('supplier'), Column::text('trip'), Column::detail('foreign_amount', 'number'), Column::text('currency'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [Column::money('balance')];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return $this->own('purchases')->whereNull('purchases.deleted_at')->whereIn('purchases.status', Purchase::COMMITTED)->where('purchases.balance_due', '>', 0)
            ->join('currencies', 'currencies.id', '=', 'purchases.currency_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')->leftJoin('trips', 'trips.id', '=', 'purchases.trip_id')
            ->select([
                'purchases.id as operation_id', 'purchases.id as record_id', 'purchases.order_date as date', 'purchases.code', 'purchases.supplier_id', 'suppliers.name as supplier',
                'trips.name as trip', 'purchases.balance_due as foreign_amount', 'currencies.code as currency', 'purchases.balance_due_dzd as balance',
            ])
            ->selectRaw("'purchase' as record_type");
    }
}
