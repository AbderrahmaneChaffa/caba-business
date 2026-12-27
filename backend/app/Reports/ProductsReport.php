<?php

namespace App\Reports;

use App\Models\InventoryBatch;
use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Fichier des produits, avec ce qui reste en stock. */
class ProductsReport extends Report
{
    public const SECTION = 'directory';
    public const HAS_PERIOD = false;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_products');
    }

    public function chart(Criteria $criteria): array
    {
        return [];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::text('name'), Column::text('code'), Column::text('barcode'), Column::text('category'), Column::text('supplier'), Column::detail('weight', 'number'),
            ...($this->role->hasPermissionTo('view_inventory') ? [Column::detail('stock', 'number')] : []), Column::text('unit'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $stock = $this->own('inventory_batches')->whereColumn('inventory_batches.product_id', 'products.id')->whereIn('status', InventoryBatch::OWNED)
            ->selectRaw('coalesce(sum(quantity_remaining), 0)');

        return $this->own('products')->whereNull('products.deleted_at')->leftJoin('units', 'units.id', '=', 'products.base_unit_id')
            ->leftJoin('product_categories', 'product_categories.id', '=', 'products.category_id')->leftJoin('suppliers', 'suppliers.id', '=', 'products.supplier_id')
            ->select([
                'products.id as operation_id', 'products.id as record_id', 'products.code', 'products.barcode', 'product_categories.name as category', 'suppliers.name as supplier',
                'products.weight', 'units.symbol as unit',
            ])
            ->selectRaw("'product' as record_type, {$this->productName()} as name")->selectSub($stock, 'stock');
    }
}
