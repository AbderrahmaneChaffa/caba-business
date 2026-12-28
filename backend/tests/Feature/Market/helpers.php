<?php

use App\Market\StoreService;
use App\Models\MarketCategory;
use App\Models\Store;
use App\Models\SystemSetting;
use App\Models\User;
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

/** Ligne de panier de cette annonce. */
function wants(array $listing, int $quantity = 1, ?string $variant = null): array
{
    return ['listing_id' => $listing['id'], 'variant_id' => $variant, 'quantity' => $quantity];
}

/**
 * Commande d'un visiteur, livree a Alger. Sans total precise, il envoie celui que le panier lui montre.
 *
 * @param  list<array<string, mixed>>  $lines
 */
function order(array $lines, array $data = [], ?string $key = null): TestResponse
{
    $data = [
        'lines' => $lines, 'wilaya' => 16, 'contact_name' => 'Amina Haddad', 'contact_phone' => '0661 22 33 44', 'commune' => 'Hydra', 'address' => '5 rue des Pins', ...$data,
    ];
    $data['expected_total'] ??= visitor('cart', 'POST', array_intersect_key($data, array_flip(['lines', 'wilaya', 'fulfilments'])))->assertOk()->json('data.total');

    return visitor('orders', 'POST', $data, ['Idempotency-Key' => $key ?? (string) Str::uuid()]);
}

/** Commande recue par la boutique, telle que le commercant la voit. */
function receivedOrder(Company $company, TestResponse $placed, int $index = 0): array
{
    $number = $placed->assertCreated()->json("data.{$index}.number");
    $id = $company->get("store/orders?search={$number}")->assertOk()->json('data.0.id');

    return $company->get("store/orders/{$id}")->assertOk()->json('data');
}

function setOrder(Company $company, string $order, string $status, array $data = [], string $as = 'owner'): TestResponse
{
    return $company->put("store/orders/{$order}/status", ['status' => $status, ...$data], $as);
}

/** Commande relue par l'acheteur, avec la cle de son lien. */
function tracked(TestResponse $placed, int $index = 0): TestResponse
{
    ['number' => $number, 'key' => $key] = $placed->json("data.{$index}");

    return visitor("orders/{$number}", headers: ['X-Order-Key' => $key]);
}

/** Acheteur connecte, adresse e-mail confirmee. @return array{User, string} */
function shopper(string $email = 'amina@example.test', bool $isVerified = true): array
{
    $user = User::factory()->create(['email' => $email, 'account' => 'customer', 'email_verified_at' => $isVerified ? now() : null]);

    return [$user, $user->createToken('test')->plainTextToken];
}

/** Requete d'un acheteur connecte. */
function buyer(string $token, string $path, string $method = 'GET', array $data = [], array $headers = []): TestResponse
{
    return visitor($path, $method, $data, ['Authorization' => "Bearer {$token}", ...$headers]);
}
