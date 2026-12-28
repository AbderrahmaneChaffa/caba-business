<?php

use App\Market\ListingService;
use App\Models\Listing;
use App\Models\Product;
use App\Models\SystemSetting;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';

/** Decision de l'administration sur une annonce. */
function decideListing(string $id, string $action, ?string $reason = 'Motif'): Listing
{
    return CurrentWorkspace::everywhere(function () use ($id, $action, $reason) {
        $listing = Listing::withoutGlobalScope('workspace')->findOrFail($id);

        return CurrentWorkspace::within($listing->workspace()->sole(), fn () => app(ListingService::class)->decide($listing, $action, $reason));
    });
}

beforeEach(function () {
    Storage::fake('media');
    $this->ours = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->store = openStore($this->ours);
});

test('un produit du catalogue se publie sans etre recopie', function () {
    $product = boxedProduct($this->ours, ['name' => 'REF-88 lot Istanbul']);
    $this->ours->get('store/listings/candidates')->assertOk()->assertJsonPath('data.0.id', $product);
    $listing = $this->ours->post('store/listings', ['product_id' => $product, 'title' => 'Montre classique', 'price' => '2500'])->assertCreated()
        ->assertJsonPath('data.status', 'draft')->assertJsonPath('data.missing', ['category', 'photo'])->json('data');
    $this->ours->get('store/listings/candidates')->assertJsonCount(0, 'data');
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertStatus(422)->assertJsonPath('error.missing', ['category', 'photo']);

    $this->ours->put("store/listings/{$listing['id']}", ['title' => 'Montre classique', 'price' => '2500', 'market_category_id' => marketCategory()])->assertOk();
    $this->ours->call('POST', "products/{$product}/images", ['file' => photo()])->assertCreated();
    expect(found())->toBe([]);
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertOk()->assertJsonPath('data.is_live', true);

    expect(found())->toBe(['Montre classique'])
        ->and(DB::table('products')->count())->toBe(1);
    // Deja publie : le meme produit n'a pas une deuxieme annonce
    $this->ours->post('store/listings', ['product_id' => $product, 'title' => 'Double', 'price' => '1'])->assertUnprocessable()->assertJsonValidationErrors('product_id');
});

test('rien de confidentiel ne sort dans la fiche, la liste ou l accueil', function () {
    $product = boxedProduct($this->ours, ['name' => 'SECRET-PRODUIT', 'description' => 'SECRET-NOTE', 'supplier_id' => supplier($this->ours, 'SECRET-FOURNISSEUR')]);
    $listing = publish($this->ours, ['stock' => '37', 'details' => [['label' => 'Bracelet', 'value' => 'Cuir']]], $product);
    $page = visitor("listings/{$listing['slug']}")->assertOk();

    expect(array_keys($page->json('data')))->toEqualCanonicalizing([
        'id', 'slug', 'title', 'unit_names', 'unit_quantity', 'price', 'regular_price', 'has_range', 'promo_until', 'image', 'availability', 'left',
        'has_variants', 'store', 'category', 'description', 'details', 'published_at', 'images', 'variants', 'similar',
    ])->and(array_keys($page->json('data.store')))->toEqualCanonicalizing([
        'slug', 'name', 'headline', 'wilaya', 'delivery_enabled', 'pickup_enabled', 'free_delivery_from', 'logo', 'rates',
    ]);
    foreach (["listings/{$listing['slug']}", 'listings', 'home', 'stores', "stores/{$this->store->slug}"] as $path) {
        $body = visitor($path)->assertOk()->getContent();
        // Ni nom interne, ni fournisseur, ni cout d'achat, ni stock exact, ni identifiant de l'espace ou du produit
        foreach (['SECRET', '1000.0', '"37', ':37', $this->ours->workspace->id, $product, 'cost', 'supplier', 'margin', 'warehouse'] as $secret) {
            expect($body)->not->toContain($secret);
        }
    }
});

test('un visiteur ne lit aucune table interne, meme en le demandant', function () {
    $listing = publish($this->ours);
    CurrentWorkspace::enterMarket();
    foreach (['products', 'product_variants', 'inventory_batches', 'stock_movements', 'purchases', 'purchase_items', 'sales', 'sale_items', 'expenses', 'trips', 'suppliers', 'customers', 'landed_costs', 'product_prices', 'audit_logs', 'workspace_settings', 'notifications'] as $table) {
        expect(DB::table($table)->count())->toBe(0, $table);
    }
    expect(DB::table('listings')->pluck('id')->all())->toBe([$listing['id']])
        ->and(DB::table('product_images')->count())->toBe(1)
        ->and(DB::table('listings')->update(['price' => 1]))->toBe(0)
        ->and(DB::table('product_images')->delete())->toBe(0);
    CurrentWorkspace::leave();
});

test('un espace ne voit ni ne modifie les annonces et photos d un autre', function () {
    $theirs = Company::create();
    openStore($theirs);
    $listing = publish($theirs);
    $product = $listing['product']['id'];
    $image = $theirs->get("products/{$product}/images")->json('data.0.id');

    $this->ours->get("store/listings/{$listing['id']}")->assertNotFound();
    $this->ours->put("store/listings/{$listing['id']}", ['title' => 'Vol', 'price' => '1'])->assertNotFound();
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'pause'])->assertNotFound();
    $this->ours->delete("store/listings/{$listing['id']}")->assertNotFound();
    $this->ours->post('store/listings', ['product_id' => $product, 'title' => 'Vol', 'price' => '1'])->assertUnprocessable();
    $this->ours->get("products/{$product}/images")->assertNotFound();
    $this->ours->call('POST', "products/{$product}/images", ['file' => photo()])->assertNotFound();
    $this->ours->delete("products/{$product}/images/{$image}")->assertNotFound();
    $this->ours->get('store/listings')->assertJsonCount(0, 'data');
    expect(found())->toBe(['Montre classique']);
});

test('seuls les roles prevus publient', function (string $role, int $status) {
    $this->ours->get('store/listings', $role)->assertStatus($status);
    $this->ours->post('store/listings', ['product_id' => boxedProduct($this->ours), 'title' => 'Montre', 'price' => '10'], $role)->assertStatus($status === 200 ? 201 : 403);
})->with([['admin', 200], ['manager', 200], ['staff', 403], ['accountant', 403]]);

test('la quantite en ligne suit le stock du depot de la boutique, en unites de vente', function () {
    $product = boxedProduct($this->ours);
    $listing = publish($this->ours, ['stock' => '100', 'unit_id' => unit('ctn'), 'price' => '90000'], $product);
    $available = fn () => $this->ours->get("store/listings/{$listing['id']}")->json('data.available');
    // 100 pieces : deux cartons de 40, le reste ne fait pas un carton
    expect($available())->toBe(2);

    sale($this->ours, ['items' => [['product_id' => $product, 'quantity' => '21']]])->assertCreated();
    expect($available())->toBe(1);
    adjust($this->ours, $product, ['quantity' => '40'])->assertCreated();
    expect($available())->toBe(0);
    expect(visitor("listings/{$listing['slug']}")->json('data'))->toMatchArray(['availability' => 'out', 'left' => null]);
    stocked($this->ours, $product, '200', '1000');
    expect($available())->toBe(5)->and(visitor("listings/{$listing['slug']}")->json('data'))->toMatchArray(['availability' => 'low', 'left' => 5]);

    // Un autre depot expedie : c'est son stock qui compte
    $other = warehouse($this->ours, 'Boutique');
    $this->ours->put('store', storeData(['slug' => $this->store->slug, 'warehouse_id' => $other]))->assertOk();
    expect($available())->toBe(0);
});

test('le commercant limite la quantite vendue en ligne', function () {
    $listing = publish($this->ours, ['stock' => '50', 'quantity_left' => 3]);
    expect($listing['available'])->toBe(3);
    $this->ours->put("store/listings/{$listing['id']}", ['title' => 'Montre classique', 'price' => '2500', 'market_category_id' => marketCategory(), 'quantity_left' => null])->assertOk()->assertJsonPath('data.available', 50);
});

test('un produit sans stock suivi est toujours disponible', function () {
    $service = boxedProduct($this->ours, ['track_inventory' => false]);
    $listing = publish($this->ours, ['stock' => '0'], $service);
    expect($listing['available'])->toBeNull()->and(visitor("listings/{$listing['slug']}")->json('data.availability'))->toBe('in_stock');
});

test('un produit decline se vend par variante, chacune avec son stock et son prix', function () {
    $product = boxedProduct($this->ours, ['variants' => [['name' => 'Noir'], ['name' => 'Or'], ['name' => 'Rose']]]);
    [$black, $gold, $rose] = array_column($this->ours->get("products/{$product}")->json('data.variants'), 'id');
    stocked($this->ours, $product, '10', '1000', data: ['variant_id' => $black]);
    stocked($this->ours, $product, '2', '1000', data: ['variant_id' => $gold]);

    $listing = $this->ours->post('store/listings', ['product_id' => $product, 'title' => 'Montre', 'market_category_id' => marketCategory(), 'price' => '2500', 'promo_price' => '2000'])->assertCreated()->json('data');
    expect($listing['missing'])->toBe(['photo', 'variants']);
    $this->ours->call('POST', "products/{$product}/images", ['file' => photo()])->assertCreated();
    $save = fn (array $variants) => $this->ours->put("store/listings/{$listing['id']}", ['title' => 'Montre', 'market_category_id' => marketCategory(), 'price' => '2500', 'promo_price' => '2000', 'variants' => $variants]);
    $save([['variant_id' => $black, 'is_active' => true], ['variant_id' => $gold, 'is_active' => true, 'price' => '4000'], ['variant_id' => $rose, 'is_active' => false]])->assertOk()->assertJsonPath('data.available', 12);
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertOk();

    $page = visitor("listings/{$listing['slug']}")->json('data');
    expect($page)->toMatchArray(['price' => '2000.000000', 'regular_price' => '2500.000000', 'has_range' => true])
        ->and(array_map(fn ($variant) => [$variant['name'], $variant['price'], $variant['left']], $page['variants']))->toBe([['Noir', '2000.000000', null], ['Or', '4000.000000', 2]]);
    // Variante d'un autre produit, puis promotion plus chere que le prix de la variante
    $save([['variant_id' => (string) Str::uuid(), 'is_active' => true]])->assertUnprocessable()->assertJsonValidationErrors('variants.0.variant_id');
    $save([['variant_id' => $gold, 'is_active' => true, 'price' => '4000', 'promo_price' => '4000']])->assertUnprocessable()->assertJsonValidationErrors('variants.0.promo_price');
    // Une annonce publiee ne peut pas perdre toutes ses variantes
    $save([])->assertStatus(422)->assertJsonPath('error.missing', ['variants']);
});

test('l annonce suit son produit : archive, supprime ou renomme', function () {
    $product = boxedProduct($this->ours, ['variants' => [['name' => 'Noir']]]);
    $variant = $this->ours->get("products/{$product}")->json('data.variants.0');
    $listing = publish($this->ours, ['variants' => [['variant_id' => $variant['id'], 'is_active' => true]]], $product);
    $this->ours->put("products/{$product}", ['variants' => [['id' => $variant['id'], 'name' => 'Noir mat', 'code' => $variant['code']]]])->assertOk();
    expect(visitor("listings/{$listing['slug']}")->json('data.variants.0.name'))->toBe('Noir mat');

    $this->ours->put("products/{$product}", ['is_active' => false])->assertOk();
    expect(found())->toBe([]);
    $this->ours->put("products/{$product}", ['is_active' => true])->assertOk();
    expect(found())->toHaveCount(1);
    $this->ours->put("products/{$product}", ['variants' => []])->assertOk();
    expect(found())->toHaveCount(1)->and(visitor("listings/{$listing['slug']}")->json('data.has_variants'))->toBeFalse();
    $this->ours->delete("products/{$product}")->assertStatus(409);
});

test('une promotion vaut entre ses deux dates', function (?string $from, ?string $until, bool $isOn) {
    $listing = publish($this->ours, ['promo_price' => '1900', 'promo_from' => $from, 'promo_until' => $until]);
    $page = visitor("listings/{$listing['slug']}")->json('data');
    expect($page['price'])->toBe($isOn ? '1900.000000' : '2500.000000')->and($page['regular_price'])->toBe($isOn ? '2500.000000' : null)
        ->and(found('promo=1'))->toHaveCount($isOn ? 1 : 0)
        ->and(found('max_price=2000'))->toHaveCount($isOn ? 1 : 0)
        ->and(visitor('home')->json('data.promotions'))->toHaveCount($isOn ? 1 : 0);
})->with([
    'sans date' => [null, null, true],
    'en cours' => [now()->subDay()->toDateString(), now()->addDay()->toDateString(), true],
    'dernier jour' => [null, now('Africa/Algiers')->toDateString(), true],
    'finie' => [null, now('Africa/Algiers')->subDay()->toDateString(), false],
    'a venir' => [now('Africa/Algiers')->addDay()->toDateString(), null, false],
]);

test('saisies refusees', function (array $data, string $field) {
    $product = boxedProduct($this->ours);
    $this->ours->post('store/listings', ['product_id' => $product, 'title' => 'Montre', 'price' => '2500', ...$data])->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    'prix nul' => [['price' => '0'], 'price'],
    'prix negatif' => [['price' => '-5'], 'price'],
    'prix absent' => [['price' => null], 'price'],
    'promotion plus chere' => [['promo_price' => '2500'], 'promo_price'],
    'dates inversees' => [['promo_price' => '10', 'promo_from' => '2026-12-31', 'promo_until' => '2026-12-01'], 'promo_until'],
    'categorie inconnue' => [['market_category_id' => '00000000-0000-4000-8000-000000000000'], 'market_category_id'],
    'unite sans contenu' => [['unit_id' => fn () => unit('kg')], 'unit_id'],
]);

test('l administration controle avant, retire apres, et le commercant ne contourne rien', function () {
    SystemSetting::store(['market_review_listings' => true]);
    $listing = publish($this->ours);
    expect($listing['status'])->toBe('pending')->and(found())->toBe([]);
    decideListing($listing['id'], 'approve', null);
    expect(found())->toHaveCount(1);

    $before = visitor("listings/{$listing['slug']}")->json('data.image.url');
    decideListing($listing['id'], 'remove', 'Contrefaçon');
    expect(found())->toBe([])->and(visitor("listings/{$listing['slug']}")->getStatusCode())->toBe(404);
    Storage::disk('media')->assertMissing(str_replace('/media/', '', $before));
    $this->ours->get("store/listings/{$listing['id']}")->assertJsonPath('data.status', 'removed')->assertJsonPath('data.status_reason', 'Contrefaçon');
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertStatus(409);
    $this->ours->put("store/listings/{$listing['id']}", ['title' => 'Autre', 'price' => '5'])->assertStatus(409)->assertJsonPath('error.code', 'LISTING_REMOVED');
    $this->ours->delete("store/listings/{$listing['id']}")->assertStatus(409);
    decideListing($listing['id'], 'restore', null);
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertOk();
    expect(found())->toHaveCount(1);
});

test('photos : ordre, maximum, derniere photo d une annonce publiee', function () {
    $product = boxedProduct($this->ours);
    $listing = publish($this->ours, [], $product);
    $add = fn () => $this->ours->call('POST', "products/{$product}/images", ['file' => photo(60, 40)]);
    $add()->assertCreated();
    [$first, $second] = array_column($this->ours->get("products/{$product}/images")->json('data'), 'id');
    $this->ours->put("products/{$product}/images", ['order' => [$second, $first]])->assertOk()->assertJsonPath('data.0.id', $second);
    $this->ours->put("products/{$product}/images", ['order' => [$second]])->assertUnprocessable();
    expect(visitor("listings/{$listing['slug']}")->json('data.images.0.width'))->toBe(60);

    $this->ours->delete("products/{$product}/images/{$first}")->assertOk();
    $this->ours->delete("products/{$product}/images/{$second}")->assertStatus(409)->assertJsonPath('error.code', 'LAST_IMAGE');
    expect(Storage::disk('media')->allFiles('products'))->toHaveCount(2);
    foreach (range(1, 7) as $ignored) {
        $add()->assertCreated();
    }
    $add()->assertUnprocessable()->assertJsonValidationErrors('file');
    expect(Storage::disk('media')->allFiles('products'))->toHaveCount(16);
});

test('les photos comptent dans l espace de stockage de l offre', function () {
    subscribe($this->ours, 'free');
    DB::table('plans')->where('slug', 'free')->update(['limits' => DB::raw("(limits::jsonb || '{\"max_storage_mb\": 0}'::jsonb)::json")]);
    $product = boxedProduct($this->ours);
    $this->ours->call('POST', "products/{$product}/images", ['file' => photo()])->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
    expect(Storage::disk('media')->allFiles('products'))->toBe([]);
});

test('recherche sans accent, sans ordre, en arabe et avec une faute', function () {
    foreach (['Théière en cuivre gravée', 'ساعة يد كلاسيكية', 'Montre automatique acier'] as $title) {
        publish($this->ours, ['title' => $title, 'stock' => '1']);
    }
    expect(found('search=' . urlencode('THEIERE')))->toBe(['Théière en cuivre gravée'])
        ->and(found('search=' . urlencode('cuivre théière')))->toBe(['Théière en cuivre gravée'])
        ->and(found('search=' . urlencode('ساعه')))->toBe(['ساعة يد كلاسيكية'])
        ->and(found('search=montres%20introuvable'))->toBe([])
        ->and(found('search=' . urlencode('%')))->toHaveCount(3)
        ->and(visitor('listings?search=autmatique')->json('meta'))->toMatchArray(['total' => 1, 'is_approximate' => true])
        ->and(found('search=automatiqe&sort=price'))->toBe(['Montre automatique acier'])
        // Le nom de la categorie aussi : « bijoux »
        ->and(found('search=bijoux'))->toHaveCount(3);
});

test('filtres et tris', function () {
    $theirs = Company::create();
    $other = openStore($theirs);
    publish($this->ours, ['title' => 'A montre', 'price' => '3000', 'stock' => '1']);
    publish($this->ours, ['title' => 'B sac', 'price' => '1000', 'stock' => '0', 'market_category_id' => marketCategory('sacs-accessoires')]);
    publish($theirs, ['title' => 'C montre', 'price' => '2000', 'stock' => '1']);
    Listing::withoutGlobalScope('workspace')->where('title', 'C montre')->toBase()->update(['sold_count' => 4]);

    expect(found('sort=price'))->toBe(['B sac', 'C montre', 'A montre'])
        ->and(found('sort=-price'))->toBe(['A montre', 'C montre', 'B sac'])
        ->and(found('sort=popular')[0])->toBe('C montre')
        ->and(found('category=sacs-accessoires'))->toBe(['B sac'])
        ->and(found("store={$other->slug}"))->toBe(['C montre'])
        ->and(found('min_price=1500&max_price=2500'))->toBe(['C montre'])
        ->and(found('in_stock=1&sort=price'))->toBe(['C montre', 'A montre'])
        ->and(found('category=inconnue'))->toBe([])
        ->and(visitor('listings?per_page=2')->json('meta'))->toMatchArray(['last_page' => 2, 'total' => 3]);
    $home = visitor('home')->json('data');
    expect(array_column($home['popular'], 'title'))->toBe(['C montre'])
        ->and(collect($home['categories'])->firstWhere('slug', 'montres-bijoux')['listings_count'])->toBe(2);
    foreach (['sort=name', 'min_price=abc', 'per_page=500', 'search[]=x'] as $wrong) {
        visitor("listings?{$wrong}")->assertUnprocessable();
    }
});
