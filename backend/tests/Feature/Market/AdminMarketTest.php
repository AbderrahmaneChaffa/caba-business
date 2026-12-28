<?php

use App\Models\MarketCategory;
use App\Models\Notice;
use App\Models\PlatformLog;
use App\Models\SystemSetting;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../Platform/helpers.php';

beforeEach(function () {
    Notification::fake();
    Storage::fake('media');
    $this->ours = Company::create('admin', 'manager');
    [$this->admin, $token] = superAdmin();
    $this->as = fn (string $method, string $path = '', array $data = []) => bearer($token, $method, rtrim("admin/market/{$path}", '/'), $data);
    $this->logged = fn () => PlatformLog::where('category', 'admin')->orderBy('created_at')->pluck('event')->all();
});

test('une boutique se controle : accord, renvoi, suspension, retablissement, chacun trace et annonce', function () {
    openMarket();
    $this->ours->put('store', storeData())->assertOk();
    $this->ours->put('store/rates', ['rates' => [['wilaya' => 16, 'fee' => '400']]])->assertOk();
    // Un brouillon ne regarde que son commercant
    ($this->as)('GET', 'stores')->assertOk()->assertJsonCount(0, 'data');
    ($this->as)('GET', 'stores/' . storeOf($this->ours)->id)->assertNotFound();

    $this->ours->put('store/status', ['action' => 'submit'])->assertOk();
    $id = ($this->as)('GET', 'stores?status=pending')->assertOk()->assertJsonPath('data.0.workspace.name', $this->ours->workspace->name)->json('data.0.id');
    $act = fn (string $action, ?string $reason = null) => ($this->as)('PUT', "stores/{$id}/status", ['action' => $action, 'reason' => $reason]);

    $act('send_back')->assertJsonValidationErrors('reason');
    $act('send_back', 'Adresse incomplete')->assertOk()->assertJsonPath('data.status', 'draft');
    // Renvoyee, elle reste visible de l'administration
    ($this->as)('GET', 'stores?search=belkacem')->assertJsonCount(1, 'data');
    $this->ours->put('store/status', ['action' => 'submit'])->assertOk();
    $act('approve')->assertOk()->assertJsonPath('data.status', 'active')->assertJsonPath('data.is_open', true)->assertJsonPath('data.is_blocked', false);
    visitor('stores/belkacem-import')->assertOk();
    $act('approve')->assertStatus(409);
    $act('suspend', 'Contrefacons')->assertOk()->assertJsonPath('data.status_reason', 'Contrefacons');
    visitor('stores/belkacem-import')->assertNotFound();
    $this->ours->put('store/status', ['action' => 'reopen'])->assertStatus(409);
    $act('restore', 'Annonces retirees')->assertOk();
    visitor('stores/belkacem-import')->assertOk();

    expect(($this->logged)())->toBe(['store_sent_back', 'store_approved', 'store_suspended', 'store_restored'])
        ->and(PlatformLog::where('event', 'store_suspended')->sole()->only(['reason', 'label', 'workspace_id', 'user_id']))
        ->toBe(['reason' => 'Contrefacons', 'label' => 'Belkacem Import', 'workspace_id' => $this->ours->workspace->id, 'user_id' => $this->admin->id])
        ->and(CurrentWorkspace::everywhere(fn () => Notice::withoutGlobalScope('workspace')->where('type', 'store_status')->where('user_id', $this->ours->members['owner']->id)->count()))->toBe(4);
});

test('une annonce se controle sans rien montrer du stock, du cout ni des ventes', function () {
    openStore($this->ours);
    SystemSetting::store(['market_review_listings' => true]);
    $listing = publish($this->ours);
    expect($listing['status'])->toBe('pending');
    $act = fn (string $action, ?string $reason = null) => ($this->as)('PUT', "listings/{$listing['id']}/status", ['action' => $action, 'reason' => $reason]);

    $page = ($this->as)('GET', "listings/{$listing['id']}")->assertOk()->assertJsonPath('data.is_visible', false)->json('data');
    expect(array_keys($page))->toBe([
        'id', 'slug', 'title', 'status', 'updated_at', 'is_visible', 'price', 'regular_price', 'image', 'store', 'category', 'open_reports_count',
        'description', 'details', 'status_reason', 'published_at', 'unit_names', 'unit_quantity', 'images', 'variants', 'cases', 'logs',
    ])->and(json_encode($page))->not->toContain('Fiche interne')->not->toContain('1000.000000');

    $act('approve')->assertOk()->assertJsonPath('data.status', 'published')->assertJsonPath('data.is_visible', true);
    visitor("listings/{$listing['slug']}")->assertOk();
    $photo = visitor("listings/{$listing['slug']}")->json('data.images.0.url');
    $act('remove', 'Article interdit')->assertOk()->assertJsonPath('data.status', 'removed');
    visitor("listings/{$listing['slug']}")->assertNotFound();
    // L'ancienne adresse de la photo ne montre plus rien
    expect(($this->as)('GET', "listings/{$listing['id']}")->json('data.images.0.url'))->not->toBe($photo);
    $this->ours->put("store/listings/{$listing['id']}/status", ['action' => 'publish'])->assertStatus(409);
    $act('restore', 'Erreur de notre part')->assertOk()->assertJsonPath('data.status', 'paused');
    expect(($this->logged)())->toBe(['listing_approved', 'listing_removed', 'listing_restored']);

    // Un brouillon ne se lit pas
    $draft = $this->ours->post('store/listings', ['product_id' => boxedProduct($this->ours), 'title' => 'Secret', 'price' => '10'])->assertCreated()->json('data.id');
    ($this->as)('GET', "listings/{$draft}")->assertNotFound();
    ($this->as)('GET', 'listings?search=secret')->assertJsonCount(0, 'data');
});

test('les commandes se lisent sans leur acheteur ; seule une reclamation montre ses coordonnees', function () {
    openStore($this->ours);
    $listing = publish($this->ours);
    $placed = order([wants($listing)], ['contact_email' => 'amina@example.com', 'note' => 'Sonner deux fois']);
    $received = receivedOrder($this->ours, $placed);
    setOrder($this->ours, $received['id'], 'confirmed')->assertOk();
    $personal = ['Amina', '0661', 'amina@example.com', 'rue des Pins', 'Hydra', 'Sonner'];

    foreach (['orders', '', 'stores/' . storeOf($this->ours)->id] as $path) {
        $content = ($this->as)('GET', $path)->assertOk()->getContent();
        foreach ($personal as $detail) {
            expect($content)->not->toContain($detail);
        }
    }
    expect(array_keys(($this->as)('GET', 'orders')->json('data.0')))->toBe(['id', 'number', 'status', 'fulfilment', 'wilaya', 'total', 'created_at', 'store', 'open_claim_id']);
    // Chercher un nom ou un telephone ne dit pas non plus qu'une commande existe
    ($this->as)('GET', 'orders?search=Amina')->assertJsonCount(0, 'data');
    ($this->as)('GET', 'orders?search=0661')->assertJsonCount(0, 'data');

    ['number' => $number, 'key' => $key] = $placed->json('data.0');
    visitor("orders/{$number}/claim", 'POST', ['reason' => 'not_received', 'message' => 'Rien recu'], ['X-Order-Key' => $key])->assertCreated();
    $claim = ($this->as)('GET', 'orders')->json('data.0.open_claim_id');
    $case = ($this->as)('GET', "cases/{$claim}")->assertOk()->assertJsonPath('data.order.contact_phone', '0661 22 33 44')->assertJsonPath('data.order.items.0.title', 'Montre classique');
    // Ni l'adresse, ni la note : elles n'aident pas a trancher
    expect($case->getContent())->not->toContain('rue des Pins')->not->toContain('Sonner');
});

test('les chiffres comptent toutes les boutiques', function () {
    openStore($this->ours);
    $theirs = Company::create('admin');
    openStore($theirs);
    order([wants(publish($this->ours))])->assertCreated();
    $second = receivedOrder($theirs, order([wants(publish($theirs), 2)], ['wilaya' => 31]));
    setOrder($theirs, $second['id'], 'refused', ['reason' => 'Rupture'])->assertOk();

    $data = ($this->as)('GET')->assertOk()->json('data');
    expect($data['stores']['open'])->toBe(2)
        ->and($data['listings']['live'])->toBe(2)
        ->and(array_diff_key($data['orders'], ['wilayas' => 1]))->toBe(['days' => 30, 'placed' => 2, 'lost' => 1, 'delivered' => 0, 'amount' => '2900.00'])
        ->and($data['orders']['wilayas'])->toBe([['wilaya' => 16, 'count' => 1], ['wilaya' => 31, 'count' => 1]])
        ->and(array_sum(array_column($data['weeks'], 'count')))->toBe(2)->and($data['weeks'])->toHaveCount(12)
        ->and($data['waiting'])->toBe(['stores' => 0, 'listings' => 0, 'reports' => 0, 'claims' => 0]);
});

test('les categories se tiennent en trois langues, et la recherche suit leur nom', function () {
    openStore($this->ours);
    $names = fn (string $fr) => ['name' => ['fr' => $fr, 'ar' => 'ساعات', 'en' => 'Clocks'], 'icon' => 'watch', 'is_active' => true];
    ($this->as)('POST', 'categories', ['name' => ['fr' => 'Horloges'], 'icon' => 'watch', 'is_active' => true])->assertJsonValidationErrors(['name.ar', 'name.en']);
    ($this->as)('POST', 'categories', [...$names('Horloges'), 'icon' => 'fusee'])->assertJsonValidationErrors('icon');
    ($this->as)('POST', 'categories', $names('Horloges'))->assertCreated();
    ($this->as)('POST', 'categories', $names('Horloges'))->assertCreated();
    expect(MarketCategory::where('name->fr', 'Horloges')->orderBy('position')->pluck('slug')->all())->toBe(['horloges', 'horloges-2']);
    $id = MarketCategory::where('slug', 'horloges')->value('id');

    publish($this->ours, ['title' => 'Coucou suisse', 'market_category_id' => $id]);
    expect(found('search=horloges'))->toBe(['Coucou suisse'])->and(found('search=pendules'))->toBe([]);
    ($this->as)('PUT', "categories/{$id}", $names('Pendules & réveils'))->assertOk();
    expect(found('search=pendules'))->toBe(['Coucou suisse'])->and(found('search=reveils'))->toBe(['Coucou suisse'])->and(found('search=coucou'))->toBe(['Coucou suisse'])
        ->and(MarketCategory::find($id)->slug)->toBe('horloges');

    // Utilisee : elle se cache, elle ne se supprime pas
    ($this->as)('DELETE', "categories/{$id}")->assertStatus(409)->assertJsonPath('error.code', 'CATEGORY_IN_USE');
    ($this->as)('PUT', "categories/{$id}", [...$names('Pendules'), 'is_active' => false])->assertOk();
    expect(array_column(visitor()->json('data.categories'), 'slug'))->not->toContain('horloges')->and(found('search=coucou'))->toBe(['Coucou suisse']);
    $list = ($this->as)('DELETE', 'categories/' . MarketCategory::where('slug', 'horloges-2')->value('id'))->assertOk()->json('data');

    $ids = array_reverse(array_column($list, 'id'));
    expect(array_column(($this->as)('PUT', 'categories/order', ['ids' => $ids])->assertOk()->json('data'), 'id'))->toBe($ids);
});

test('la liste des comptes distingue les acheteurs des commercants', function () {
    openMarket();
    visitor(); // sort de la session du SuperAdmin
    test()->postJson('/api/v1/auth/register', ['account' => 'customer', 'name' => 'Yacine', 'email' => 'yacine@example.com', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026'])->assertCreated();
    [, $token] = superAdmin('autre@example.test');
    bearer($token, 'GET', 'admin/users?account=customer')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.account', 'customer');
    bearer($token, 'GET', 'admin/overview')->assertOk()->assertJsonPath('data.users.customers', 1);
});
