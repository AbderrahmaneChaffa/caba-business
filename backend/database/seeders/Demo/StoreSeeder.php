<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoClient;
use App\Demo\DemoWorld;
use App\Market\StoreService;
use App\Models\MarketCategory;
use App\Models\PlatformLog;
use App\Models\Store;
use App\Support\CurrentWorkspace;

/** Boutique publique et ses annonces. Le prix est celui du detail ; quelques annonces sont en promotion. */
final class StoreSeeder
{
    public const OPENED = 66;

    public function __construct(private readonly StoreService $stores)
    {
    }

    public function run(DemoWorld $world, DemoData $data): void
    {
        $world->on(self::OPENED, '11:00', function () use ($world, $data): void {
            $world->api->put('store', [...$data->market['store'], 'warehouse_id' => $world->id('DEPOT')]);
            $world->api->put('store/rates', ['rates' => array_map(
                fn (int $wilaya, array $rate) => ['wilaya' => $wilaya, 'fee' => $rate[0], 'days_min' => $rate[1], 'days_max' => $rate[2]], array_keys($data->market['rates']), $data->market['rates'],
            )]);
            $world->api->upload('store/images/logo', CatalogueSeeder::image('logo-boutique'));
            $world->api->upload('store/images/banner', CatalogueSeeder::image('banniere-boutique'));
        });

        $position = 0;
        foreach ($data->market['listings'] as $code => $listing) {
            // Une annonce attend l'arrivee de son produit ; la derniere reste un brouillon
            $position++;
            $day = min(self::OPENED - intdiv($position, 14), $this->arrival($data, $code) - 1);
            $isDraft = $position === count($data->market['listings']);
            $world->on($day, (12 + $position % 6) . ':' . (10 + $position), fn () => $this->listing($world, $data, $code, $listing, publish: !$isDraft));
        }
        $world->on(self::OPENED - 2, '18:30', fn () => $world->api->put('store/status', ['action' => 'submit']));
        $world->on(self::OPENED - 3, '09:30', fn () => $this->approve($world));
    }

    /** @param  array<int, mixed>  $listing */
    private function listing(DemoWorld $world, DemoData $data, string $code, array $listing, bool $publish): void
    {
        [$title, $category, $promotion, $sentence, $details] = $listing;
        [, , , , , , , , $retail, , $variants] = $data->products[$code];

        $created = $world->api->post('store/listings', [
            'product_id' => $world->id($code), 'title' => $title, 'market_category_id' => MarketCategory::where('slug', $category)->value('id'),
            'price' => (string) $retail, 'promo_price' => $promotion, 'description' => $sentence . "\nProduit fictif d’une boutique de démonstration.",
            'details' => array_map(fn (string $label, string $value) => ['label' => $label, 'value' => $value], array_keys($details), $details),
            'variants' => array_map(fn (string $variant) => ['variant_id' => $world->id("{$code} {$variant}"), 'is_active' => true], $variants),
        ], 'manager');
        $world->ids["annonce {$code}"] = $created['id'];

        if ($publish) {
            $world->api->put("store/listings/{$created['id']}/status", ['action' => 'publish'], 'manager');
        }
    }

    private function approve(DemoWorld $world): void
    {
        $store = $world->api->get('store')['store'];
        if ($store['status'] === 'pending') {
            CurrentWorkspace::everywhere(fn () => $this->stores->decide($store['id'], 'approve', null));
            PlatformLog::record(PlatformLog::ADMIN, 'store_approved', CurrentWorkspace::everywhere(fn () => Store::withoutGlobalScope('workspace')->find($store['id'])), ['demo' => true], by: $world->superAdmin);
            DemoClient::forgetContext();
        }
    }

    private function arrival(DemoData $data, string $product): int
    {
        $days = [];
        foreach ($data->trade['purchases'] as $code => $purchase) {
            if ($purchase[9] && in_array($product, array_column($data->lines($code), 'product'), true)) {
                $days[] = $purchase[9][0][0];
            }
        }

        return max($days);
    }
}
