<?php

namespace App\Reports;

use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Corrections de stock, au cout des pieces. Le stock de depart n'est ni une perte ni un gain. */
class CorrectionsReport extends Report
{
    public const GROUPS = ['reason', 'month', 'product', 'warehouse'];

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_inventory');
    }

    public function chart(Criteria $criteria): array
    {
        return $this->seesCosts() ? ['loss'] : [];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('product'), Column::text('variant'), Column::text('warehouse'), Column::text('reason'), Column::text('notes'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            ...($criteria->isDetailed() || $criteria->has('product') ? [Column::quantity(), Column::unit()] : []),
            ...($this->seesCosts() ? [Column::money('loss')] : []),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return $this->own('inventory_adjustments', 'adjustments')->whereNull('adjustments.deleted_at')->where('adjustments.reason', '<>', 'opening')
            ->where('adjustments.status', '<>', 'rejected')->whereBetween('adjustments.adjustment_date', [$criteria->from, $criteria->to])
            ->join('products', 'products.id', '=', 'adjustments.product_id')->leftJoin('units', 'units.id', '=', 'products.base_unit_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'adjustments.variant_id')->leftJoin('warehouses', 'warehouses.id', '=', 'adjustments.warehouse_id')
            ->select([
                'adjustments.id as operation_id', 'adjustments.product_id as record_id', 'adjustments.adjustment_date as date', 'adjustments.code', 'adjustments.product_id',
                'product_variants.name as variant', 'adjustments.warehouse_id', 'warehouses.name as warehouse', 'adjustments.reason as reason_id', 'adjustments.notes',
                'adjustments.quantity', 'units.symbol as unit',
            ])
            ->selectRaw("'stock' as record_type, {$this->productName()} as product, {$this->text('reason.')} || adjustments.reason as reason, -adjustments.total_cost as loss");
    }
}
