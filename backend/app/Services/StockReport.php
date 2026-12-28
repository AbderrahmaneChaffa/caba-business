<?php

namespace App\Services;

use App\Models\InventoryBatch;
use App\Models\MarketOrderItem;
use App\Models\Product;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Lectures du stock. Tout vient des lots ; aucun total n'est enregistre a part.
 */
class StockReport
{
    /**
     * Produits suivis, avec : on_hand (dans ce depot, ou partout), reserved (la part promise a des commandes de
     * Caba Market), in_transit, stock_value, total_on_hand (partout, seul compare au seuil d'alerte).
     *
     * @return Builder<Product>
     */
    public function levels(?string $warehouse = null): Builder
    {
        $here = $warehouse ? 'warehouse_id = ?' : 'true';
        $bindings = $warehouse ? [$warehouse] : [];

        $levels = InventoryBatch::owned()->groupBy('product_id')->select('product_id')
            ->selectRaw("coalesce(sum(quantity_remaining) filter (where status = 'active' and {$here}), 0) as on_hand", $bindings)
            ->selectRaw("coalesce(sum(quantity_remaining) filter (where status = 'in_transit' and {$here}), 0) as in_transit", $bindings)
            ->selectRaw("coalesce(sum(quantity_remaining * unit_cost) filter (where {$here}), 0) as stock_value", $bindings)
            ->selectRaw("coalesce(sum(quantity_remaining) filter (where status = 'active'), 0) as total_on_hand");

        $reserved = MarketOrderItem::query()->join('market_orders', 'market_orders.id', '=', 'market_order_items.order_id')->where('market_orders.status', 'pending')
            ->when($warehouse, fn (Builder $query) => $query->where('market_orders.warehouse_id', $warehouse))
            ->groupBy('market_order_items.product_id')->select('market_order_items.product_id')->selectRaw('sum(market_order_items.quantity_base) as reserved');

        return Product::query()->leftJoinSub($levels, 'levels', 'levels.product_id', '=', 'products.id')->leftJoinSub($reserved, 'orders', 'orders.product_id', '=', 'products.id')
            ->where('products.track_inventory', true)
            // Un produit archive reste visible tant qu'il en reste
            ->where(fn (Builder $query) => $query->where('products.is_active', true)->orWhereNotNull('levels.product_id'))
            ->select('products.*')
            ->selectRaw('coalesce(levels.on_hand, 0) as on_hand, coalesce(levels.in_transit, 0) as in_transit, coalesce(orders.reserved, 0) as reserved')
            ->selectRaw('coalesce(levels.stock_value, 0) as stock_value, coalesce(levels.total_on_hand, 0) as total_on_hand');
    }

    /** @param  Builder<Product>  $levels */
    public function inState(Builder $levels, ?string $state): void
    {
        match ($state) {
            'in_stock' => $levels->whereRaw('coalesce(levels.on_hand, 0) > 0'),
            'out' => $levels->whereRaw('coalesce(levels.on_hand, 0) = 0'),
            'low' => $levels->where('products.is_active', true)->where('products.min_stock_level', '>', 0)->whereRaw('coalesce(levels.total_on_hand, 0) <= products.min_stock_level'),
            null => null,
        };
    }

    public function lowCount(): int
    {
        return $this->levels()->tap(fn (Builder $query) => $this->inState($query, 'low'))->count();
    }

    /**
     * Valeur du stock aujourd'hui : quantite restante x cout de revient, lot par lot.
     *
     * @return array<string, mixed>
     */
    public function valuation(): array
    {
        $batches = fn () => DB::table('inventory_batches as batches')->where('batches.workspace_id', CurrentWorkspace::id())
            ->whereIn('batches.status', InventoryBatch::OWNED)->where('batches.quantity_remaining', '>', 0);
        $value = 'coalesce(sum(batches.quantity_remaining * batches.unit_cost), 0)::numeric(24, 6) as value, count(distinct batches.product_id) as products';
        $row = fn (object $row) => ['id' => $row->id, 'name' => $row->name, 'products' => (int) $row->products, 'value_dzd' => $row->value];
        $total = $batches()->selectRaw($value)->first();

        return [
            'total_dzd' => $total->value,
            'products' => (int) $total->products,
            'in_transit_dzd' => $batches()->where('batches.status', 'in_transit')->selectRaw($value)->value('value'),
            'by_warehouse' => $batches()->where('batches.status', 'active')->join('warehouses', 'warehouses.id', '=', 'batches.warehouse_id')
                ->groupBy('warehouses.id', 'warehouses.name')->select('warehouses.id', 'warehouses.name')->selectRaw($value)
                ->orderByDesc('value')->get()->map($row)->all(),
            'by_category' => $batches()->join('products', 'products.id', '=', 'batches.product_id')
                ->leftJoin('product_categories', 'product_categories.id', '=', 'products.category_id')
                ->groupBy('product_categories.id', 'product_categories.name')->select('product_categories.id', 'product_categories.name')->selectRaw($value)
                ->orderByDesc('value')->get()->map($row)->all(),
        ];
    }
}
