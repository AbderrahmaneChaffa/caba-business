<?php

namespace App\Reports;

use App\Models\InventoryBatch;
use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Ce qui reste en stock aujourd'hui, lot par lot, a son cout de revient. */
class StockReport extends Report
{
    public const SECTION = 'situation';
    public const GROUPS = ['product', 'category', 'warehouse'];
    public const HAS_PERIOD = false;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_inventory');
    }

    public function chart(Criteria $criteria): array
    {
        return $this->seesCosts() ? ['value'] : [];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('product'), Column::text('variant'), Column::text('category'), Column::text('warehouse'), Column::text('purchase'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            ...($criteria->isDetailed() || $criteria->has('product') ? [
                Column::quantity(), Column::unit(), ...($this->seesCosts() ? [Column::average('unit_cost', 'money', 'value', 'quantity')] : []),
            ] : []),
            ...($this->seesCosts() ? [Column::money('value')] : []),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return $this->own('inventory_batches', 'batches')->whereIn('batches.status', InventoryBatch::OWNED)->where('batches.quantity_remaining', '>', 0)
            ->join('products', 'products.id', '=', 'batches.product_id')->leftJoin('units', 'units.id', '=', 'products.base_unit_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'batches.variant_id')
            ->leftJoin('product_categories', 'product_categories.id', '=', 'products.category_id')
            ->leftJoin('warehouses', fn ($join) => $join->on('warehouses.id', '=', 'batches.warehouse_id')->where('batches.status', 'active'))
            ->leftJoin('purchase_items', fn ($join) => $join->whereRaw('purchase_items.id = coalesce(batches.purchase_item_id, batches.origin_purchase_item_id)'))
            ->leftJoin('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->select([
                'batches.id as operation_id', 'batches.product_id as record_id', 'batches.received_date as date', 'batches.product_id', 'product_variants.name as variant',
                'products.category_id', 'product_categories.name as category', 'warehouses.id as warehouse_id', 'purchases.code as purchase',
                'batches.quantity_remaining as quantity', 'units.symbol as unit',
            ])
            ->selectRaw("'stock' as record_type, {$this->productName()} as product, coalesce(warehouses.name, {$this->text('none.warehouse')}) as warehouse")
            ->selectRaw('batches.quantity_remaining * batches.unit_cost as value');
    }
}
