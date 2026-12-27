<?php

namespace App\Reports;

use App\Models\Role;
use App\Services\SoldLines;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Ventes a leur date, retours a la leur. Le benefice tient compte des frais arrives apres la vente. */
class SalesReport extends Report
{
    public const GROUPS = ['month', 'customer', 'product', 'trip'];
    public const HAS_LINES = true;

    public function __construct(Role $role, private readonly SoldLines $sold)
    {
        parent::__construct($role);
    }

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_sales');
    }

    public function chart(Criteria $criteria): array
    {
        return $this->seesCosts() ? ['revenue', 'profit'] : ['revenue'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('kind'), Column::text('customer'),
            ...($criteria->group === Criteria::LINES ? [Column::text('product'), Column::text('variant')] : []),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            // Des pieces de produits differents ne s'additionnent pas
            ...($criteria->has('product') || $criteria->group === Criteria::LINES ? [Column::quantity(), Column::unit()] : []),
            Column::money('revenue'),
            ...($this->hasCharges($criteria) ? [Column::money('invoiced')] : []),
            ...($this->seesCosts() ? [
                Column::money('cost'), Column::money('late_costs'), Column::difference('profit', 'revenue - cost - late_costs'),
                Column::percent('margin', '(revenue - cost - late_costs)', 'revenue'),
            ] : []),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        [$from, $to] = [$criteria->from, $criteria->to];
        $columns = 'kind, operation_id, line_id, sale_id, code, date, customer_id, product_id, variant_id, trip_id';
        // Le decoupage par voyage ne sert que s'il est demande : il arrondit chaque lot a part
        $sold = DB::query()->fromSub($criteria->has('trip') ? $this->sold->lots($from, $to) : $this->sold->items($from, $to), 'sold')
            ->selectRaw("{$columns}, quantity, revenue, revenue as invoiced, cost, 0 as late_costs");

        if ($this->seesCosts()) {
            $sold->unionAll(DB::query()->fromSub($this->sold->late($from, $to), 'late')->selectRaw("{$columns}, 0, 0, 0, 0, amount"));
        }
        if ($this->hasCharges($criteria)) {
            $sold->unionAll(DB::query()->fromSub($this->sold->charges($from, $to), 'charges')
                ->selectRaw('kind, operation_id, null::uuid, sale_id, code, date, customer_id, null::uuid, null::uuid, null::uuid, 0, 0, amount, 0, 0'));
        }

        return DB::query()->fromSub($sold, 'sold')->leftJoin('customers', 'customers.id', '=', 'sold.customer_id')
            ->leftJoin('products', 'products.id', '=', 'sold.product_id')->leftJoin('units', 'units.id', '=', 'products.base_unit_id')
            ->leftJoin('product_variants', 'product_variants.id', '=', 'sold.variant_id')->leftJoin('trips', 'trips.id', '=', 'sold.trip_id')
            ->select([
                'sold.operation_id', 'sold.line_id', 'sold.code', 'sold.date', 'sold.customer_id', 'sold.product_id', 'sold.trip_id', 'sold.quantity', 'sold.revenue', 'sold.invoiced',
                'sold.cost', 'sold.late_costs', 'customers.name as customer', 'product_variants.name as variant', 'units.symbol as unit', 'trips.name as trip',
            ])
            ->selectRaw("'sale' as record_type, sold.sale_id as record_id, {$this->productName()} as product")
            ->selectRaw("'" . self::T . "kind.' || sold.kind as kind");
    }

    /** Taxe et livraison portent sur la vente entiere, pas sur un produit ni un voyage. */
    private function hasCharges(Criteria $criteria): bool
    {
        return !$criteria->has('product', 'trip') && $criteria->group !== Criteria::LINES;
    }
}
