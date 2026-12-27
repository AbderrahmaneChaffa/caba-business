<?php

namespace App\Services;

use App\Models\Sale;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Ce qui a ete vendu et rendu, avec son cout. La rentabilite et les rapports lisent ces memes lignes : leurs
 * totaux ne peuvent pas differer. Une vente compte a sa date, un retour a la sienne, en negatif.
 *
 * Colonnes communes : kind, operation_id, line_id, sale_id, code, date, customer_id, product_id, variant_id,
 * trip_id, quantity, revenue, cost.
 */
class SoldLines
{
    /** Une ligne par article. Le voyage n'y est pas : un article peut venir de plusieurs. */
    public function items(string $from, string $to): Builder
    {
        $sales = $this->confirmed()->whereBetween('sales.sale_date', [$from, $to])
            ->selectRaw("'sale' as kind, sales.id as operation_id, sale_items.id as line_id, sales.id as sale_id, sales.code, sales.sale_date as date, sales.customer_id")
            ->selectRaw('sale_items.product_id, sale_items.variant_id, null::uuid as trip_id')
            ->selectRaw('sale_items.quantity_base as quantity, sale_items.revenue, coalesce(sale_items.total_cost, 0) as cost');
        $returns = $this->returned($from, $to)
            ->selectRaw("'return', sale_returns.id, sale_return_items.id, sales.id, sale_returns.code, sale_returns.return_date, sales.customer_id")
            ->selectRaw('sale_items.product_id, sale_items.variant_id, null::uuid')
            ->selectRaw('-sale_return_items.quantity, -sale_return_items.revenue, -sale_return_items.cost');

        return $sales->unionAll($returns);
    }

    /** Les memes articles, decoupes selon le voyage dont viennent leurs pieces. */
    public function lots(string $from, string $to): Builder
    {
        $origin = fn (Builder $query) => $query->leftJoin('purchase_items', 'purchase_items.id', '=', 'parts.purchase_item_id')
            ->leftJoin('purchases', 'purchases.id', '=', 'purchase_items.purchase_id');
        $sales = $this->confirmed()->leftJoin('sale_item_batches as parts', 'parts.sale_item_id', '=', 'sale_items.id')->tap($origin)
            ->whereBetween('sales.sale_date', [$from, $to])
            ->selectRaw("'sale' as kind, sales.id as operation_id, sale_items.id as line_id, sales.id as sale_id, sales.code, sales.sale_date as date, sales.customer_id")
            ->selectRaw('sale_items.product_id, sale_items.variant_id, purchases.trip_id, coalesce(parts.quantity, sale_items.quantity_base) as quantity')
            // Un service ou un article non suivi n'a pas de lot : il garde sa ligne entiere
            ->selectRaw('sale_items.revenue * coalesce(parts.quantity, sale_items.quantity_base) / sale_items.quantity_base as revenue')
            ->selectRaw('coalesce(parts.unit_cost * parts.quantity, sale_items.total_cost, 0) as cost');
        $returns = $this->returned($from, $to)->leftJoin('sale_return_batches as back', 'back.sale_return_item_id', '=', 'sale_return_items.id')
            ->leftJoin('sale_item_batches as parts', 'parts.id', '=', 'back.sale_item_batch_id')->tap($origin)
            ->selectRaw("'return', sale_returns.id, sale_return_items.id, sales.id, sale_returns.code, sale_returns.return_date, sales.customer_id")
            ->selectRaw('sale_items.product_id, sale_items.variant_id, purchases.trip_id, -coalesce(back.quantity, sale_return_items.quantity)')
            ->selectRaw('-sale_return_items.revenue * coalesce(back.quantity, sale_return_items.quantity) / sale_return_items.quantity')
            // Une piece rendue cassee n'est pas revenue en stock : son cout reste
            ->selectRaw('-coalesce(case when sale_return_items.restock then parts.unit_cost else 0 end * back.quantity, sale_return_items.cost)');

        return $sales->unionAll($returns);
    }

    /**
     * Frais arrives apres la vente : ecart entre le cout de revient actuel d'un achat et celui fige sur ses pieces
     * deja vendues, a la date de la vente. Au cout moyen, le cout d'une piece ne vient plus d'un achat precis :
     * ces produits n'y figurent pas.
     *
     * @return Builder  colonnes communes sans quantity, revenue ni cost, et « amount »
     */
    public function late(string $from, string $to): Builder
    {
        return $this->parts()->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->where('products.costing_method', 'FIFO')->whereBetween('sales.sale_date', [$from, $to])
            ->whereColumn('costs.landed_cost_per_unit_dzd', '<>', 'parts.unit_cost')
            ->selectRaw("'sale' as kind, sales.id as operation_id, sale_items.id as line_id, sales.id as sale_id, sales.code, sales.sale_date as date, sales.customer_id")
            ->selectRaw('sale_items.product_id, sale_items.variant_id, purchases.trip_id')
            ->selectRaw('(costs.landed_cost_per_unit_dzd - parts.unit_cost) * (parts.quantity - coalesce(back.restocked, 0)) as amount');
    }

    /** Pieces vendues (parts), rattachees a l'achat dont elles viennent, avec ce qui en est revenu (back). */
    public function parts(): Builder
    {
        $back = DB::table('sale_return_batches')->join('sale_return_items', 'sale_return_items.id', '=', 'sale_return_batches.sale_return_item_id')
            ->whereColumn('sale_return_batches.sale_item_batch_id', 'parts.id')
            ->selectRaw('sum(sale_return_batches.quantity) as quantity, sum(sale_return_batches.quantity) filter (where sale_return_items.restock) as restocked')
            ->selectRaw('sum(sale_return_items.revenue * sale_return_batches.quantity / sale_return_items.quantity) as revenue');

        return $this->confirmed()->join('sale_item_batches as parts', 'parts.sale_item_id', '=', 'sale_items.id')
            ->join('purchase_items', 'purchase_items.id', '=', 'parts.purchase_item_id')
            ->join('landed_costs as costs', fn ($join) => $join->on('costs.purchase_item_id', '=', 'purchase_items.id')->where('costs.is_current', true))
            ->join('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoinLateral($back, 'back');
    }

    /** Taxe et livraison facturees au client : dans le total de la vente, mais ni recette de marchandise ni benefice. */
    public function charges(string $from, string $to): Builder
    {
        $sales = $this->sales()->whereBetween('sale_date', [$from, $to])->whereColumn('total_amount', '<>', 'revenue')
            ->selectRaw("'sale' as kind, sales.id as operation_id, sales.id as sale_id, sales.code, sales.sale_date as date, sales.customer_id, sales.total_amount - sales.revenue as amount");
        $returns = $this->sales()->join('sale_returns', 'sale_returns.sale_id', '=', 'sales.id')->whereNull('sale_returns.cancelled_at')
            ->whereBetween('sale_returns.return_date', [$from, $to])->whereColumn('sale_returns.amount', '<>', 'sale_returns.revenue')
            ->selectRaw("'return', sale_returns.id, sales.id, sale_returns.code, sale_returns.return_date, sales.customer_id, sale_returns.revenue - sale_returns.amount");

        return $sales->unionAll($returns);
    }

    private function sales(): Builder
    {
        return DB::table('sales')->where('sales.workspace_id', CurrentWorkspace::id())->whereNull('sales.deleted_at')->whereIn('sales.status', Sale::COMMITTED);
    }

    private function confirmed(): Builder
    {
        return $this->sales()->join('sale_items', 'sale_items.sale_id', '=', 'sales.id');
    }

    private function returned(string $from, string $to): Builder
    {
        return $this->confirmed()->join('sale_return_items', 'sale_return_items.sale_item_id', '=', 'sale_items.id')
            ->join('sale_returns', 'sale_returns.id', '=', 'sale_return_items.sale_return_id')
            ->whereNull('sale_returns.cancelled_at')->whereBetween('sale_returns.return_date', [$from, $to]);
    }
}
