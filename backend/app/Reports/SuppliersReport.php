<?php

namespace App\Reports;

use App\Models\Purchase;
use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Fichier des fournisseurs. */
class SuppliersReport extends Report
{
    public const SECTION = 'directory';
    public const HAS_PERIOD = false;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_suppliers');
    }

    public function chart(Criteria $criteria): array
    {
        return [];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::text('name'), Column::text('code'), Column::text('country'), Column::text('city'), Column::text('address'), Column::text('phone'), Column::text('email'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return $this->role->hasPermissionTo('view_purchases') ? [Column::money('purchases_total', 'purchases')] : [];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $bought = $this->own('purchases')->whereColumn('purchases.supplier_id', 'suppliers.id')->whereNull('purchases.deleted_at')
            ->whereIn('purchases.status', Purchase::COMMITTED)->selectRaw('coalesce(sum(total_amount_dzd), 0)');

        return $this->own('suppliers')->whereNull('suppliers.deleted_at')
            ->select(['suppliers.id as operation_id', 'suppliers.id as record_id', 'suppliers.name', 'suppliers.code', 'suppliers.country', 'suppliers.city', 'suppliers.address', 'suppliers.phone', 'suppliers.email'])
            ->selectRaw("'supplier' as record_type")->selectSub($bought, 'purchases_total');
    }
}
