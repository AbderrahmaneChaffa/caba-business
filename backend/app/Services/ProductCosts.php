<?php

namespace App\Services;

use App\Models\InventoryBatch;
use App\Models\Purchase;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Cout d'une piece, pour decider d'un prix. Deux lectures : le dernier arrivage dit ce que coutera le
 * prochain, la moyenne du stock dit ce qu'ont coute les pieces a vendre.
 *
 * L'article est un produit, ou une de ses variantes : « product_id » et « variant_id » (null) de la requete.
 */
class ProductCosts
{
    /**
     * Ajoute latest_cost, latest_is_estimated, latest_on, latest_purchase_id, latest_purchase_code,
     * average_cost et stock_quantity a une requete dont « items » porte product_id et variant_id.
     */
    public function join(Builder $query): Builder
    {
        $workspace = CurrentWorkspace::id();
        // Un achat commande mais pas encore recu compte : c'est souvent avant l'arrivee qu'on fixe le prix
        $latest = DB::table('landed_costs')->join('purchase_items', 'purchase_items.id', '=', 'landed_costs.purchase_item_id')
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->where('landed_costs.workspace_id', $workspace)->where('landed_costs.is_current', true)
            ->whereNull('purchases.deleted_at')->whereIn('purchases.status', Purchase::COMMITTED)
            ->whereRaw('purchase_items.product_id = items.product_id and purchase_items.variant_id is not distinct from items.variant_id')
            ->orderByDesc('purchases.order_date')->orderByDesc('purchases.created_at')->orderByDesc('purchase_items.sort_order')->limit(1)
            ->select([
                'landed_costs.landed_cost_per_unit_dzd as latest_cost', 'landed_costs.is_estimated as latest_is_estimated',
                'purchases.order_date as latest_on', 'purchases.id as latest_purchase_id', 'purchases.code as latest_purchase_code',
            ]);
        $stock = DB::table('inventory_batches')->where('workspace_id', $workspace)->whereIn('status', InventoryBatch::OWNED)->where('quantity_remaining', '>', 0)
            ->whereRaw('inventory_batches.product_id = items.product_id and inventory_batches.variant_id is not distinct from items.variant_id')
            ->selectRaw('sum(quantity_remaining) as stock_quantity, round(sum(quantity_remaining * unit_cost) / sum(quantity_remaining), 6) as average_cost');

        return $query->leftJoinLateral($latest, 'latest')->leftJoinLateral($stock, 'stock');
    }

    /** @return array{latest: ?array<string, mixed>, average: ?array<string, mixed>} */
    public function of(string $product, ?string $variant): array
    {
        $row = $this->join(DB::query()->fromSub(DB::query()->selectRaw('?::uuid as product_id, ?::uuid as variant_id', [$product, $variant]), 'items'))
            ->first(['latest.*', 'stock.*']);

        return [
            'latest' => $row->latest_cost === null ? null : [
                'unit_cost_dzd' => $row->latest_cost, 'is_estimated' => $row->latest_is_estimated, 'on' => $row->latest_on,
                'purchase' => ['id' => $row->latest_purchase_id, 'code' => $row->latest_purchase_code],
            ],
            'average' => $row->average_cost === null ? null : ['unit_cost_dzd' => $row->average_cost, 'quantity' => $row->stock_quantity],
        ];
    }
}
