<?php

use App\Market\StoreService;
use App\Models\MarketCategory;
use App\Models\Store;
use App\Models\SystemSetting;
use App\Support\CurrentWorkspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;

require_once __DIR__ . '/../Sales/helpers.php';

function openMarket(bool $isOpen = true): void
{
    SystemSetting::store(['market_open' => $isOpen]);
}

/** Page publique, lue par un visiteur sans compte. */
function visitor(string $path = '', string $method = 'GET', array $data = [], array $headers = []): TestResponse
{
    app()->forgetInstance('current_workspace_id');
    app()->forgetInstance('current_workspace');
    app('auth')->forgetGuards();

    $response = test()->json($method, rtrim("/api/v1/market/{$path}", '/'), $data, $headers);
    app()->forgetInstance('market_visitor'); // une vraie requete finit ici

    return $response;
}

/** Boutique complete, avec livraison a Alger (400 DA) et Oran (700 DA), et retrait. */
function storeData(array $data = []): array
{
    return [
        'name' => 'Belkacem Import', 'slug' => 'belkacem-import', 'phone' => '0550 12 34 56', 'wilaya' => 16, 'address' => '12 rue Didouche Mourad',
        'delivery_enabled' => true, 'pickup_enabled' => true, ...$data,
    ];
}

/** Boutique visible des acheteurs. */
function openStore(Company $company, array $data = []): Store
{
    openMarket();
    $company->put('store', storeData(['slug' => 'boutique-' . strtolower(Str::random(8)), ...$data]))->assertOk();
    $company->put('store/rates', ['rates' => [['wilaya' => 16, 'fee' => '400'], ['wilaya' => 31, 'fee' => '700', 'days_min' => 2, 'days_max' => 4]]])->assertOk();
    $company->put('store/status', ['action' => 'submit'])->assertOk();
    $store = storeOf($company);

    return $store->status === 'pending' ? decideStore($store, 'approve') : $store;
}

function decideStore(Store $store, string $action, ?string $reason = null): Store
{
    return CurrentWorkspace::everywhere(fn () => app(StoreService::class)->decide($store->id, $action, $reason));
}

function storeOf(Company $company): Store
{
    return CurrentWorkspace::everywhere(fn () => Store::withoutGlobalScope('workspace')->where('workspace_id', $company->workspace->id)->sole());
}

function photo(int $width = 1200, int $height = 900, string $name = 'photo.jpg'): UploadedFile
{
    return UploadedFile::fake()->image($name, $width, $height);
}

function marketCategory(string $slug = 'montres-bijoux'): string
{
    return MarketCategory::where('slug', $slug)->value('id');
}

/** Annonce publiee d'une piece a 2 500 DA. « stock » entre d'abord en depot, a 1 000 DA la piece. */
function publish(Company $company, array $data = [], ?string $product = null): array
{
    $stock = $data['stock'] ?? '20';
    $product ??= boxedProduct($company, ['name' => 'Fiche interne ' . Str::random(4)]);
    if (!isset($data['variants']) && (int) $stock > 0) {
        stocked($company, $product, $stock, '1000');
    }
    $company->call('POST', "products/{$product}/images", ['file' => photo()])->assertCreated();
    $listing = $company->post('store/listings', [
        'product_id' => $product, 'title' => 'Montre classique', 'market_category_id' => marketCategory(), 'price' => '2500',
        ...array_diff_key($data, ['stock' => 1]),
    ])->assertCreated()->json('data');

    return $company->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertOk()->json('data');
}

/** Titres trouves par une recherche publique, dans l'ordre. */
function found(string $query = ''): array
{
    return array_column(visitor("listings?{$query}")->assertOk()->json('data'), 'title');
}
