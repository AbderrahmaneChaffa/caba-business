<?php

use App\Models\Store;
use App\Models\Subscription;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    Storage::fake('media');
    $this->ours = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->theirs = Company::create();
});

test('une boutique se prepare, demande son ouverture, puis devient visible', function () {
    openMarket();
    $this->ours->get('store')->assertOk()->assertJsonPath('data.store', null)->assertJsonPath('data.needs_review', true);

    $this->ours->put('store', storeData())->assertOk()
        ->assertJsonPath('data.store.status', 'draft')->assertJsonPath('data.store.is_open', false)
        // La livraison est annoncee sans aucun tarif
        ->assertJsonPath('data.store.missing', ['rates']);
    $this->ours->put('store/status', ['action' => 'submit'])->assertStatus(422)->assertJsonPath('error.missing', ['rates']);
    $this->ours->put('store/rates', ['rates' => [['wilaya' => 16, 'fee' => '400', 'days_min' => 1, 'days_max' => 2]]])->assertOk()->assertJsonPath('data.store.missing', []);
    $this->ours->put('store/status', ['action' => 'submit'])->assertOk()->assertJsonPath('data.store.status', 'pending');
    visitor('stores/belkacem-import')->assertNotFound();

    decideStore(storeOf($this->ours), 'approve');
    visitor('stores/belkacem-import')->assertOk()->assertJsonPath('data.name', 'Belkacem Import')->assertJsonPath('data.rates.0.fee', '400.000000');
    visitor('stores')->assertOk()->assertJsonPath('meta.total', 1);
});

test('une boutique s ouvre seule si l administration ne controle pas', function () {
    App\Models\SystemSetting::store(['market_review_stores' => false]);
    expect(openStore($this->ours)->is_open)->toBeTrue();
});

test('le marche reste ferme tant que l administration ne l ouvre pas', function () {
    openStore($this->ours);
    openMarket(false);

    visitor()->assertOk()->assertJsonPath('data.is_open', false)->assertJsonCount(69, 'data.wilayas');
    visitor('stores')->assertForbidden()->assertJsonPath('error.code', 'MARKET_CLOSED');
});

test('une page publique ne montre que les colonnes prevues', function () {
    $store = openStore($this->ours, ['legal_name' => 'SARL Belkacem', 'registry_number' => '16/00-123', 'tax_number' => '0016']);

    expect(array_keys(visitor("stores/{$store->slug}")->assertOk()->json('data')))->toEqualCanonicalizing([
        'slug', 'name', 'headline', 'wilaya', 'logo', 'banner', 'description', 'phone', 'whatsapp', 'email', 'commune', 'address',
        'legal_name', 'registry_number', 'tax_number', 'delivery_enabled', 'delivery_note', 'free_delivery_from', 'pickup_enabled', 'pickup_note', 'rates',
    ])->and(array_keys(visitor('stores')->json('data.0')))->toEqualCanonicalizing(['slug', 'name', 'headline', 'wilaya', 'logo', 'banner']);
});

test('un espace ne lit ni ne modifie la boutique d un autre', function () {
    $theirs = openStore($this->theirs, ['slug' => 'la-leur']);
    $this->ours->get('store')->assertOk()->assertJsonPath('data.store', null);
    $this->ours->put('store', storeData(['slug' => 'la-leur']))->assertUnprocessable()->assertJsonValidationErrors('slug');
    $this->ours->put('store', storeData(['warehouse_id' => warehouse($this->theirs)]))->assertUnprocessable()->assertJsonValidationErrors('warehouse_id');
    $this->ours->put('store', storeData())->assertOk();

    expect(storeOf($this->theirs)->only(['name', 'slug']))->toBe(['name' => 'Belkacem Import', 'slug' => 'la-leur'])
        ->and(storeOf($this->ours)->id)->not->toBe($theirs->id);
    // Un membre d'ailleurs, a l'adresse de cette entreprise
    app()->forgetInstance('current_workspace_id');
    app('auth')->forgetGuards();
    test()->actingAs($this->ours->members['owner']->fresh())->getJson("/api/v1/workspaces/{$this->theirs->workspace->id}/store")->assertForbidden();
});

test('seuls les roles prevus gerent la boutique', function (string $role, int $read, int $write) {
    $this->ours->get('store', $role)->assertStatus($read);
    $this->ours->put('store', storeData(), $role)->assertStatus($write);
})->with([['admin', 200, 200], ['manager', 200, 403], ['staff', 200, 403], ['accountant', 200, 403]]);

test('la boutique disparait avec l abonnement, et revient avec lui', function () {
    $store = openStore($this->ours);
    $isVisible = fn () => visitor("stores/{$store->slug}")->getStatusCode() === 200;
    expect($isVisible())->toBeTrue();

    subscribe($this->ours, 'pro');
    $subscription = Subscription::where('workspace_id', $this->ours->workspace->id)->sole();
    foreach (['past_due' => false, 'active' => true, 'cancelled' => false] as $status => $expected) {
        $subscription->update(['status' => $status]);
        expect($isVisible())->toBe($expected, $status);
    }
    $subscription->update(['status' => 'active']);
    $this->ours->workspace->refresh()->update(['status' => 'suspended']);
    expect($isVisible())->toBeFalse();
    $this->ours->workspace->update(['status' => 'active']);
    expect($isVisible())->toBeTrue();
});

test('une offre sans boutique ferme celle de ses abonnes', function () {
    $store = openStore($this->ours);
    subscribe($this->ours, 'pro');
    Subscription::where('workspace_id', $this->ours->workspace->id)->sole()->touch();
    $plan = App\Models\Plan::where('slug', 'pro')->sole();
    $plan->update(['features' => [...$plan->features, 'online_store' => false]]);

    visitor("stores/{$store->slug}")->assertNotFound();
    $this->ours->put('store', storeData())->assertForbidden()->assertJsonPath('error.code', 'FEATURE_NOT_IN_PLAN');
    $this->ours->get('store')->assertOk()->assertJsonPath('data.is_included', false);
});

test('le commercant ferme et rouvre, mais ne leve pas une suspension', function () {
    $store = openStore($this->ours);
    $this->ours->put('store/status', ['action' => 'close'])->assertOk()->assertJsonPath('data.store.is_open', false);
    visitor("stores/{$store->slug}")->assertNotFound();
    $this->ours->put('store/status', ['action' => 'reopen'])->assertOk()->assertJsonPath('data.store.is_open', true);

    decideStore($store, 'suspend', 'Contrefaçons signalées');
    $this->ours->get('store')->assertJsonPath('data.store.status', 'suspended')->assertJsonPath('data.store.status_reason', 'Contrefaçons signalées');
    foreach (['reopen', 'submit', 'close', 'withdraw'] as $action) {
        $this->ours->put('store/status', ['action' => $action])->assertStatus(409);
    }
    // Prevenu, avec le motif ; un role qui ne gere pas la boutique ne l'est pas
    $told = collect($this->ours->get('notifications')->json('data'))->where('type', 'store_status')->pluck('data.reason', 'data.action');
    expect($told->all())->toEqualCanonicalizing(['approve' => null, 'suspend' => 'Contrefaçons signalées']);
    expect(collect($this->ours->get('notifications', 'staff')->json('data'))->pluck('type'))->not->toContain('store_status');
    decideStore($store, 'restore');
    visitor("stores/{$store->slug}")->assertOk();
});

test('l adresse d une boutique deja ouverte ne change plus', function () {
    $store = openStore($this->ours);
    $this->ours->put('store', storeData(['slug' => 'nouvelle-adresse']))->assertUnprocessable()->assertJsonValidationErrors('slug');
    $this->ours->put('store', storeData(['slug' => $store->slug, 'name' => 'Belkacem et fils']))->assertOk()->assertJsonPath('data.store.name', 'Belkacem et fils');
});

test('une boutique ouverte garde ce dont un acheteur a besoin', function () {
    $store = openStore($this->ours);
    $this->ours->put('store', storeData(['slug' => $store->slug, 'phone' => null]))->assertUnprocessable()->assertJsonValidationErrors('phone');
    $this->ours->put('store', storeData(['slug' => $store->slug, 'delivery_enabled' => false, 'pickup_enabled' => false]))->assertUnprocessable();
    $this->ours->put('store/rates', ['rates' => []])->assertUnprocessable()->assertJsonValidationErrors('rates');
    expect(visitor("stores/{$store->slug}")->json('data.phone'))->toBe('0550 12 34 56');
});

test('adresses, tarifs et wilayas mal formes sont refuses', function (string $path, array $data, string $field) {
    $this->ours->put('store', storeData())->assertOk();
    $this->ours->put($path, $data)->assertUnprocessable()->assertJsonValidationErrors($field);
})->with([
    'majuscules' => ['store', storeData(['slug' => 'Belkacem']), 'slug'],
    'espace' => ['store', storeData(['slug' => 'a b c']), 'slug'],
    'wilaya inconnue' => ['store', storeData(['wilaya' => 70]), 'wilaya'],
    'tarif negatif' => ['store/rates', ['rates' => [['wilaya' => 1, 'fee' => '-1']]], 'rates.0.fee'],
    'wilaya en double' => ['store/rates', ['rates' => [['wilaya' => 1, 'fee' => '1'], ['wilaya' => 1, 'fee' => '2']]], 'rates.0.wilaya'],
    'delais inverses' => ['store/rates', ['rates' => [['wilaya' => 1, 'fee' => '1', 'days_min' => 5, 'days_max' => 2]]], 'rates.0.days_max'],
]);

test('une image est redessinee, dans deux tailles, puis remplacee sans laisser l ancienne', function () {
    $this->ours->put('store', storeData())->assertOk();
    $upload = fn (UploadedFile $file) => $this->ours->call('POST', 'store/images/logo', ['file' => $file]);
    $first = $upload(photo(3000, 1500))->assertOk()->json('data.store.logo');
    $path = str_replace('/media/', '', $first['url']);

    Storage::disk('media')->assertExists([$path, str_replace('/media/', '', $first['thumbnail'])]);
    expect(getimagesizefromstring(Storage::disk('media')->get($path)))->toMatchArray([0 => 1400, 1 => 700, 'mime' => 'image/webp']);

    $upload(photo(200, 200))->assertOk();
    Storage::disk('media')->assertMissing($path);
    $this->ours->delete('store/images/logo')->assertOk()->assertJsonPath('data.store.logo', null);
    expect(Storage::disk('media')->allFiles())->toBe([]);
});

test('un fichier qui n est pas une image est refuse', function () {
    $this->ours->put('store', storeData())->assertOk();
    $upload = fn (UploadedFile $file) => $this->ours->call('POST', 'store/images/logo', ['file' => $file])->assertUnprocessable()->assertJsonValidationErrors('file');

    $upload(UploadedFile::fake()->createWithContent('logo.jpg', '<?php echo 1;'));
    $upload(UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
    // Une vraie en-tete JPEG, puis n'importe quoi
    $upload(UploadedFile::fake()->createWithContent('logo.jpg', "\xFF\xD8\xFF\xE0" . str_repeat('x', 500)));
    expect(Storage::disk('media')->allFiles())->toBe([]);
});

test('la base ne montre a un visiteur que les boutiques ouvertes', function () {
    openStore($this->ours);
    $this->theirs->put('store', storeData(['slug' => 'brouillon']))->assertOk();
    supplier($this->ours, 'Fournisseur secret');
    App\Support\CurrentWorkspace::enterMarket();

    // Sans aucun filtre de l'application
    expect(DB::table('stores')->count())->toBe(1)
        ->and(DB::table('store_delivery_rates')->count())->toBe(2)
        ->and(DB::table('suppliers')->count())->toBe(0)
        ->and(DB::table('workspaces')->count())->toBe(0)
        ->and(DB::table('stores')->update(['name' => 'Pirate']))->toBe(0)
        ->and(Store::count())->toBe(1);
    App\Support\CurrentWorkspace::leave();
});
