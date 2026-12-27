<?php

namespace App\Reports;

use App\Models\Purchase;
use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Achats engages, a la date de commande, au taux de chaque achat. */
class PurchasesReport extends Report
{
    public const GROUPS = ['month', 'supplier', 'trip', 'product'];
    public const HAS_LINES = true;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_purchases');
    }

    public function chart(Criteria $criteria): array
    {
        return ['amount_dzd'];
    }

    protected function details(Criteria $criteria): array
    {
        $isLines = $criteria->group === Criteria::LINES;

        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('supplier'), Column::text('trip'),
            ...($isLines ? [Column::text('product'), Column::text('variant')] : []),
            // Le montant en devise est celui de l'achat entier : il tromperait a cote d'un seul produit
            ...($isLines || $criteria->has('product') ? [] : [Column::detail('foreign_amount', 'number'), Column::text('currency'), Column::detail('exchange_rate', 'rate')]),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            ...($criteria->has('product') || $criteria->group === Criteria::LINES ? [Column::quantity(), Column::unit()] : []),
            Column::money('amount_dzd'),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return $this->own('purchases')->whereNull('purchases.deleted_at')->whereIn('purchases.status', Purchase::COMMITTED)
            ->whereBetween('purchases.order_date', [$criteria->from, $criteria->to])
            ->join('purchase_items', 'purchase_items.purchase_id', '=', 'purchases.id')
            ->join('currencies', 'currencies.id', '=', 'purchases.currency_id')
            ->leftJoin('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')->leftJoin('trips', 'trips.id', '=', 'purchases.trip_id')
            ->join('products', 'products.id', '=', 'purchase_items.product_id')->leftJoin('units', 'units.id', '=', 'products.base_unit_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'purchase_items.variant_id')
            ->select([
                'purchases.id as operation_id', 'purchases.id as record_id', 'purchase_items.id as line_id', 'purchases.order_date as date', 'purchases.code',
                'purchases.supplier_id', 'suppliers.name as supplier', 'purchases.trip_id', 'trips.name as trip',
                'purchase_items.product_id', 'product_variants.name as variant', 'units.symbol as unit', 'purchase_items.quantity_base as quantity',
                'purchases.total_amount as foreign_amount', 'currencies.code as currency', 'purchases.exchange_rate', 'purchase_items.line_total_dzd as amount_dzd',
            ])
            ->selectRaw("'purchase' as record_type, {$this->productName()} as product");
    }
}
