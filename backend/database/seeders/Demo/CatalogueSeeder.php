<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;
use Illuminate\Http\UploadedFile;

/** Fournisseurs, categories, produits et leurs dessins. Chacun est enregistre la veille de son premier achat. */
final class CatalogueSeeder
{
    public function run(DemoWorld $world, DemoData $data): void
    {
        $world->on(330, '09:00', function () use ($world, $data): void {
            foreach (array_unique(array_column($data->products, 2)) as $name) {
                $world->ids[$name] = $world->api->post('categories', ['name' => $name], 'manager')['id'];
            }
        });

        foreach ($data->suppliers as $code => [$name, $country, $city, $currency, $terms, [$contact, $position, $phone], $notes]) {
            $world->on($data->firstSeen($code) + 2, '09:30', function () use ($world, $code, $name, $country, $city, $currency, $terms, $contact, $position, $phone, $notes): void {
                $world->ids[$code] = $world->api->post('suppliers', [
                    'code' => $code, 'name' => $name, 'country' => $country, 'city' => $city, 'payment_terms' => $terms, 'notes' => $notes,
                    'preferred_currency_id' => $world->id($currency),
                    'contacts' => [['name' => $contact, 'position' => $position, 'whatsapp' => $phone, 'is_primary' => true]],
                ], 'staff')['id'];
            });
        }

        foreach ($data->products as $code => $product) {
            $world->on($data->firstBought($code) + 1, '10:00', fn () => $this->product($world, $code, $product));
        }
        $world->on(329, '09:00', fn () => $world->api->put('price-settings', ['target_margin' => '25', 'rounding' => 'nearest_50'], 'manager'));
    }

    /** @param  array<int, mixed>  $product */
    private function product(DemoWorld $world, string $code, array $product): void
    {
        [$name, $arabic, $category, $supplier, $perCarton, $weight, $minimum, , , $image, $variants] = $product;

        $created = $world->api->post('products', [
            'code' => $code, 'name' => $name, 'name_fr' => $name, 'name_ar' => $arabic,
            'category_id' => $world->id($category), 'supplier_id' => $world->id($supplier),
            'packagings' => [['unit_id' => $world->id('ctn'), 'quantity' => (string) $perCarton]], 'purchase_unit_id' => $world->id('ctn'),
            'weight' => $weight, 'min_stock_level' => (string) $minimum,
            'variants' => array_map(fn (string $variant) => ['name' => $variant], $variants),
        ], 'manager');
        $world->ids[$code] = $created['id'];
        foreach ($created['variants'] ?? [] as $variant) {
            $world->ids["{$code} {$variant['name']}"] = $variant['id'];
        }
        $world->api->upload("products/{$created['id']}/images", self::image($image), as: 'manager');
    }

    /** Un dessin de « resources/demo » : aucune photo, ni personne ni marque reelle. */
    public static function image(string $name): UploadedFile
    {
        return new UploadedFile(resource_path("demo/{$name}.jpg"), "{$name}.jpg", 'image/jpeg', test: true);
    }
}
