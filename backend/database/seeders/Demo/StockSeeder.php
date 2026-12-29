<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;
use Illuminate\Support\Facades\DB;

/** Deux lieux, les reassorts de la boutique, et les ecarts que revele le quotidien : casse, vol, inventaire. */
final class StockSeeder
{
    /** [jours, produit, variante, sens, motif, pieces, note] */
    private const ADJUSTMENTS = [
        [300, 'MAI-POE', null, 'decrease', 'damaged', 2, 'Poignées cassées pendant le transport'],
        [226, 'TEL-VER', null, 'decrease', 'damaged', 14, 'Verres fêlés à l’ouverture du carton'],
        [212, 'ACC-SAC', null, 'increase', 'found', 1, 'Retrouvé derrière une étagère'],
        [138, 'MAI-TAS', null, 'decrease', 'damaged', 3, 'Lots incomplets, tasses brisées'],
        [90, 'ELE-ECO', null, 'decrease', 'promotional', 2, 'Offerts à l’ouverture de la page de la boutique'],
        [60, 'ACC-LUN', null, 'decrease', 'theft', 2, 'Constaté en fin de journée'],
        [31, 'VET-TSH', 'M', 'decrease', 'lost', 1, 'Manquant à l’inventaire'],
        [12, 'MAI-VAS', null, 'decrease', 'damaged', 1, 'Tombé du rayon'],
    ];

    public function run(DemoWorld $world, DemoData $data): void
    {
        $world->on(331, '09:00', function () use ($world): void {
            $depot = DB::table('warehouses')->where('workspace_id', $world->workspace->id)->where('is_default', true)->value('id');
            $world->ids['DEPOT'] = $depot ?? $world->api->post('warehouses', ['name' => 'Dépôt Es Sénia', 'code' => 'DEPOT', 'is_default' => true], 'manager')['id'];
            $world->api->put("warehouses/{$world->id('DEPOT')}", ['name' => 'Dépôt Es Sénia', 'code' => 'DEPOT', 'city' => 'Oran', 'address' => 'Zone d’activité, hangar 7 (fictif)', 'manager_name' => 'Manager Demo'], 'manager');
            $world->ids['SHOP'] = $world->api->post('warehouses', [
                'name' => 'Boutique centre-ville', 'code' => 'BOUTIQUE', 'city' => 'Oran', 'address' => '1, rue de la Démonstration', 'manager_name' => 'Staff Demo',
            ], 'manager')['id'];
        });

        $weekly = range(304, 4, 10);
        foreach ($weekly as $day) {
            $world->on($day, '08:40', fn () => $this->restock($world, $data));
        }
        // Encore dans la camionnette
        $world->on(0, '08:15', fn () => $this->restock($world, $data, inTransit: true));

        foreach (self::ADJUSTMENTS as [$day, $product, $variant, $type, $reason, $quantity, $notes]) {
            $world->on($day, '18:50', function () use ($world, $product, $variant, $type, $reason, $quantity, $notes): void {
                $variantId = $variant ? $world->id("{$product} {$variant}") : null;
                if ($type === 'decrease' && ($world->stock($world->id('DEPOT'))[DemoWorld::article($world->id($product), $variantId)] ?? 0) < $quantity) {
                    return;
                }
                $world->api->post('inventory/adjustments', [
                    'product_id' => $world->id($product), 'variant_id' => $variantId, 'type' => $type, 'reason' => $reason,
                    'quantity' => (string) $quantity, 'adjustment_date' => $world->today(), 'notes' => $notes,
                ], 'manager');
            });
        }
    }

    /** La boutique garde de quoi servir quelques semaines ; le depot garde le reste. */
    private function restock(DemoWorld $world, DemoData $data, bool $inTransit = false): void
    {
        $items = [];
        [$shop, $depot] = [$world->stock($world->id('SHOP')), $world->stock($world->id('DEPOT'))];
        foreach ($data->products as $code => [, , , , , , $minimum, , , , $variants]) {
            foreach ($variants ?: [null] as $variant) {
                if (!isset($world->ids[$code])) {
                    continue;
                }
                $variantId = $variant ? $world->id("{$code} {$variant}") : null;
                $target = max(4, intdiv($minimum, 2 * max(1, count($variants))));
                $article = DemoWorld::article($world->id($code), $variantId);
                $inShop = $shop[$article] ?? 0;
                $quantity = min($target * 2 - $inShop, intdiv($depot[$article] ?? 0, 2));

                if ($inShop < $target && $quantity > 0) {
                    $items[] = ['product_id' => $world->id($code), 'variant_id' => $variantId, 'quantity' => (string) $quantity];
                }
            }
        }
        if ($items) {
            $world->api->post('inventory/transfers', [
                'from_warehouse_id' => $world->id('DEPOT'), 'to_warehouse_id' => $world->id('SHOP'), 'transfer_date' => $world->today(),
                'in_transit' => $inTransit, 'notes' => 'Réassort de la boutique', 'items' => $inTransit ? array_slice($items, 0, 5) : $items,
            ], 'manager');
        }
    }
}
