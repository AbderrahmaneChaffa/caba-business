<?php

use App\Models\Plan;
use App\Models\Product;
use App\Models\Subscription;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create();
});

test('fournisseur : creation avec contacts, lecture, modification, suppression', function () {
    $response = $this->company->post('suppliers', [
        'name' => 'Yiwu Trading', 'country' => 'CN', 'city' => 'Yiwu', 'website' => 'https://yiwu.example',
        'preferred_currency_id' => currency('CNY'), 'credit_limit' => '1500.50',
        'contacts' => [['name' => 'Li Wei', 'whatsapp' => '+86 1'], ['name' => 'Zhang', 'is_primary' => true]],
    ])->assertCreated()
        ->assertJsonPath('data.code', 'SUP-0001')
        ->assertJsonPath('data.preferred_currency.code', 'CNY')
        ->assertJsonPath('data.credit_limit', '1500.500000')
        ->assertJsonPath('data.contacts.0.name', 'Zhang');
    $id = $response->json('data.id');
    [$zhang, $li] = array_column($response->json('data.contacts'), 'id');

    // Li est renomme, Zhang retire, Chen ajoute
    $this->company->put("suppliers/{$id}", ['city' => null, 'contacts' => [['id' => $li, 'name' => 'Li W.'], ['name' => 'Chen']]])->assertOk()
        ->assertJsonPath('data.name', 'Yiwu Trading')
        ->assertJsonPath('data.city', null)
        ->assertJsonPath('data.contacts.0.id', $li)
        ->assertJsonPath('data.contacts.0.is_primary', true)
        ->assertJsonPath('data.contacts.*.name', ['Li W.', 'Chen']);

    $this->company->delete("suppliers/{$id}")->assertNoContent();
    $this->company->get("suppliers/{$id}")->assertNotFound();
    $this->company->post('suppliers', ['name' => 'Suivant'])->assertJsonPath('data.code', 'SUP-0002'); // code jamais reattribue
});

test('archiver ne change que l\'etat : contacts, conditionnements et variantes restent', function () {
    $this->company->join('staff', App\Models\User::factory()->create(['email_verified_at' => now()]));
    $supplier = $this->company->post('suppliers', ['name' => 'Yiwu', 'contacts' => [['name' => 'Li Wei']]])->json('data.id');
    $product = $this->company->post('products', [
        'name' => 'Montre', 'supplier_id' => $supplier, 'variants' => [['name' => 'Rouge']],
        'packagings' => [['unit_id' => unit('ctn'), 'quantity' => 40]],
    ])->json('data.id');

    $this->company->put("suppliers/{$supplier}", ['is_active' => false], 'staff')->assertOk()
        ->assertJsonPath('data.is_active', false)->assertJsonPath('data.contacts.0.name', 'Li Wei');
    $this->company->put("products/{$product}", ['is_active' => false], 'staff')->assertOk()
        ->assertJsonPath('data.is_active', false)->assertJsonPath('data.supplier.id', $supplier)
        ->assertJsonPath('data.packagings.0.quantity', '40.000000')->assertJsonPath('data.variants.0.name', 'Rouge');

    $this->company->get('products?is_active=1')->assertJsonPath('meta.total', 0);
    $this->company->put("products/{$product}", ['is_active' => true])->assertJsonPath('data.is_active', true);
});

test('un pays non saisi reste inconnu', function () {
    $this->company->post('suppliers', ['name' => 'F'])->assertCreated()->assertJsonPath('data.country', null);
});

test('recherche, filtres, tri et pagination des fournisseurs', function () {
    foreach ([['Alpha', 'CN', true], ['beta', 'TR', true], ['Gamma 100%', 'CN', false]] as [$name, $country, $active]) {
        $this->company->post('suppliers', ['name' => $name, 'country' => $country, 'is_active' => $active])->assertCreated();
    }
    $names = fn (string $query) => $this->company->get("suppliers?{$query}")->assertOk()->json('data.*.name');

    expect($names('search=ALPH'))->toBe(['Alpha'])
        ->and($names('search=' . urlencode('0%')))->toBe(['Gamma 100%'])
        ->and($names('search=' . urlencode('%')))->toBe(['Gamma 100%']) // le caractere, pas un joker
        ->and($names('country=CN'))->toHaveCount(2)
        ->and($names('is_active=0'))->toBe(['Gamma 100%'])
        ->and($names('sort=-code'))->toBe(['Gamma 100%', 'beta', 'Alpha'])
        ->and($names('per_page=2&page=2&sort=code'))->toBe(['Gamma 100%']);

    $this->company->get('suppliers?per_page=2')->assertJsonPath('meta.total', 3)->assertJsonPath('meta.last_page', 2);
    $this->company->get('suppliers?sort=password')->assertJsonValidationErrorFor('sort');
});

test('les saisies invalides sont refusees champ par champ', function (string $path, array $data, string $field) {
    $this->company->post($path, $data)->assertStatus(422)->assertJsonValidationErrorFor($field);
})->with([
    'nom absent' => ['suppliers', [], 'name'],
    'nom non textuel' => ['suppliers', ['name' => ['x']], 'name'],
    'site non http' => ['suppliers', ['name' => 'F', 'website' => 'javascript:alert(1)'], 'website'],
    'pays inconnu' => ['suppliers', ['name' => 'F', 'country' => 'Chine'], 'country'],
    'plafond negatif' => ['suppliers', ['name' => 'F', 'credit_limit' => '-1'], 'credit_limit'],
    'contact sans nom' => ['suppliers', ['name' => 'F', 'contacts' => [['phone' => '1']]], 'contacts.0.name'],
    'poids en notation scientifique' => ['products', ['name' => 'P', 'weight' => '1e3'], 'weight'],
    'identifiant mal forme' => ['products', ['name' => 'P', 'category_id' => 'abc'], 'category_id'],
    'categorie non textuelle' => ['categories', ['name' => ['x']], 'name'],
    'taux nul' => ['exchange-rates', ['rate' => '0', 'rate_type' => 'actual', 'rate_date' => '2026-12-01'], 'rate'],
    'taux futur' => ['exchange-rates', ['rate' => '1', 'rate_type' => 'actual', 'rate_date' => '2999-01-01'], 'rate_date'],
    'taux de transaction saisi a la main' => ['exchange-rates', ['rate' => '1', 'rate_type' => 'transaction', 'rate_date' => '2026-12-01'], 'rate_type'],
    'code de devise' => ['currencies', ['code' => 'eur', 'name' => 'x'], 'code'],
    'devise deja fournie' => ['currencies', ['code' => 'EUR', 'name' => 'x'], 'code'],
    'unite deja fournie' => ['units', ['name' => 'x', 'symbol' => 'kg', 'type' => 'weight'], 'symbol'],
]);

test('un taux se saisit pour une devise etrangere, jamais pour le dinar', function () {
    $this->company->post('exchange-rates', ['currency_id' => currency('DZD'), 'rate_type' => 'actual', 'rate' => '1', 'rate_date' => '2026-12-01'])
        ->assertJsonValidationErrorFor('currency_id');
});

test('un taux officiel est unique par jour, les taux reels non', function () {
    $post = fn (string $type) => $this->company->post('exchange-rates', ['currency_id' => currency('EUR'), 'rate_type' => $type, 'rate' => '240', 'rate_date' => '2026-12-01']);

    $post('official')->assertCreated();
    $post('official')->assertJsonValidationErrorFor('rate_date');
    $post('actual')->assertCreated();
    $post('actual')->assertCreated();
});

test('un taux ne se modifie pas et reste s\'il est utilise', function () {
    $id = $this->company->post('exchange-rates', ['currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '240', 'rate_date' => '2026-12-01'])->json('data.id');
    $this->company->put("exchange-rates/{$id}", ['rate' => '1'])->assertStatus(405);

    DB::table('trips')->insert(tripRow($this->company, ['exchange_rate_id' => $id]));
    $this->company->delete("exchange-rates/{$id}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');

    DB::table('trips')->delete();
    $this->company->delete("exchange-rates/{$id}")->assertNoContent();
});

function tripRow(Company $company, array $extra): array
{
    return [
        ...\App\Models\Trip::factory()->make(['workspace_id' => $company->workspace->id])->getAttributes(),
        'id' => (string) \Illuminate\Support\Str::uuid(),
        'currency_id' => currency('EUR'),
        ...$extra,
    ];
}

test('produit : conditionnements, variantes et categorie', function () {
    $category = $this->company->post('categories', ['name' => 'Montres'])->json('data.id');
    $id = boxedProduct($this->company, [
        'category_id' => $category, 'name_ar' => 'ساعة', 'barcode' => '6130000000017',
        'variants' => [['name' => 'Rouge'], ['name' => 'Bleu', 'code' => 'BLEU']],
    ]);

    $response = $this->company->get("products/{$id}")->assertOk()
        ->assertJsonPath('data.code', 'PRD-0001')
        ->assertJsonPath('data.category.name', 'Montres')
        ->assertJsonPath('data.packagings.0.quantity', '40.000000')
        ->assertJsonPath('data.packagings.0.unit.symbol', 'ctn')
        ->assertJsonPath('data.variants.*.code', ['BLEU', 'PRD-0001-1']);
    $red = $response->json('data.variants.1.id');

    $this->company->put("products/{$id}", [
        'packagings' => [['unit_id' => unit('ctn'), 'quantity' => '48'], ['unit_id' => unit('box'), 'quantity' => '12']],
        'variants' => [['id' => $red, 'name' => 'Rouge vif'], ['name' => 'Vert']],
    ])->assertOk()
        ->assertJsonPath('data.packagings.*.quantity', ['12.000000', '48.000000'])
        ->assertJsonPath('data.variants.*.name', ['Rouge vif', 'Vert'])
        ->assertJsonPath('data.variants.*.code', ['PRD-0001-1', 'PRD-0001-2']);

    // La categorie supprimee laisse le produit en place
    $this->company->delete("categories/{$category}")->assertNoContent();
    $this->company->get("products/{$id}")->assertOk()->assertJsonPath('data.category', null);

    // Produit supprime : code, code-barres et codes des variantes redeviennent disponibles
    $this->company->delete("products/{$id}")->assertNoContent();
    $this->company->post('products', ['name' => 'P', 'code' => 'PRD-0001', 'barcode' => '6130000000017', 'variants' => [['name' => 'V', 'code' => 'PRD-0001-1']]])->assertCreated();
});

test('fournisseur habituel d\'un produit : lecture, filtre, et suppression protegee', function () {
    [$yiwu, $izmir] = array_map(fn (string $name) => $this->company->post('suppliers', ['name' => $name])->json('data.id'), ['Yiwu', 'Izmir']);
    $product = boxedProduct($this->company, ['supplier_id' => $yiwu]);
    $this->company->post('products', ['name' => 'Sans fournisseur'])->assertCreated()->assertJsonPath('data.supplier', null);

    $this->company->get("products/{$product}")->assertJsonPath('data.supplier.name', 'Yiwu');
    $this->company->get("products?supplier_id={$yiwu}")->assertJsonPath('data.*.id', [$product]);
    $this->company->get("products?supplier_id={$izmir}")->assertJsonPath('meta.total', 0);

    // Utilise par un produit : il s'archive, il ne se supprime pas
    $this->company->delete("suppliers/{$yiwu}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    $this->company->put("suppliers/{$yiwu}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
    $this->company->get("products/{$product}")->assertJsonPath('data.supplier.is_active', false);

    // Un produit supprime ne retient plus son fournisseur ; un fournisseur supprime ne se choisit plus
    $this->company->delete("products/{$product}")->assertNoContent();
    $this->company->delete("suppliers/{$yiwu}")->assertNoContent();
    $this->company->post('products', ['name' => 'P', 'supplier_id' => $yiwu])->assertJsonValidationErrorFor('supplier_id');
});

test('les conditionnements incoherents sont refuses et rien n\'est enregistre', function () {
    $post = fn (array $data) => $this->company->post('products', ['name' => 'P', ...$data]);

    $post(['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '2.5']]])->assertJsonValidationErrorFor('packagings.0.quantity');
    $post(['packagings' => [['unit_id' => unit('dz'), 'quantity' => '10']]])->assertJsonValidationErrorFor('packagings.0.unit_id');
    $post(['packagings' => [['unit_id' => unit('pcs'), 'quantity' => '2']]])->assertJsonValidationErrorFor('packagings.0.unit_id');
    $post(['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '2'], ['unit_id' => unit('ctn'), 'quantity' => '3']]])->assertJsonValidationErrorFor('packagings.0.unit_id');
    $post(['purchase_unit_id' => unit('ctn')])->assertJsonValidationErrorFor('purchase_unit_id');

    $this->company->get('products')->assertJsonPath('meta.total', 0);
});

test('l\'unite de base d\'un produit utilise ne change plus, et il ne se supprime plus', function () {
    $id = boxedProduct($this->company);
    $this->company->put("products/{$id}", ['base_unit_id' => unit('kg')])->assertJsonValidationErrorFor('packagings');

    $supplier = $this->company->post('suppliers', ['name' => 'F'])->json('data.id');
    $purchase = \App\Models\Purchase::factory()->make(['workspace_id' => $this->company->workspace->id, 'supplier_id' => $supplier, 'currency_id' => currency('EUR')])->getAttributes();
    $purchase['id'] = (string) \Illuminate\Support\Str::uuid();
    DB::table('purchases')->insert($purchase);
    DB::table('purchase_items')->insert([
        'id' => (string) \Illuminate\Support\Str::uuid(), 'purchase_id' => $purchase['id'], 'product_id' => $id, 'unit_id' => unit('pcs'),
        ...collect(\Illuminate\Support\Facades\Schema::getColumns('purchase_items'))
            ->filter(fn ($c) => !$c['nullable'] && $c['default'] === null && in_array($c['type_name'], ['numeric', 'varchar', 'int4'], true))
            ->mapWithKeys(fn ($c) => [$c['name'] => $c['type_name'] === 'varchar' ? 'x' : 1]),
    ]);

    $this->company->put("products/{$id}", ['base_unit_id' => unit('kg'), 'purchase_unit_id' => null, 'packagings' => []])->assertStatus(409);
    $this->company->delete("products/{$id}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    $this->company->delete("suppliers/{$supplier}")->assertStatus(409);
    $this->company->put("suppliers/{$supplier}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
});

test('les references communes sont en lecture seule', function () {
    $category = $this->company->get('expense-categories')->json('data.0.id');

    foreach (['currencies/' . currency('EUR'), 'units/' . unit('pcs'), "expense-categories/{$category}"] as $path) {
        $this->company->put($path, ['name' => 'X'])->assertForbidden()->assertJsonPath('error.code', 'READ_ONLY_REFERENCE');
    }
    foreach (['currencies/' . currency('AED'), 'units/' . unit('m²'), "expense-categories/{$category}"] as $path) {
        $this->company->delete($path)->assertForbidden()->assertJsonPath('error.code', 'READ_ONLY_REFERENCE');
    }
});

test('une unite utilisee garde son rapport ; son nom reste modifiable', function () {
    $unit = $this->company->post('units', ['name' => 'Palette', 'symbol' => 'pal', 'type' => 'count'])->assertCreated()
        ->assertJsonPath('data.base_factor', null)->json('data.id');
    $this->company->post('products', ['name' => 'P', 'packagings' => [['unit_id' => $unit, 'quantity' => '960']]])->assertCreated();

    $this->company->put("units/{$unit}", ['base_factor' => '100'])->assertStatus(409);
    $this->company->put("units/{$unit}", ['name' => 'Grande palette', 'base_factor' => null])->assertOk()->assertJsonPath('data.name', 'Grande palette');
    $this->company->delete("units/{$unit}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
});

test('categories : noms uniques sans tenir compte des majuscules', function () {
    $id = $this->company->post('categories', ['name' => 'Chaussures'])->assertCreated()->json('data.id');
    $this->company->post('categories', ['name' => 'CHAUSSURES'])->assertJsonValidationErrorFor('name');
    $this->company->put("categories/{$id}", ['name' => 'chaussures'])->assertOk();
});

test('la limite de produits suit l\'offre, sans abonnement celle de l\'offre gratuite', function () {
    Product::factory()->count(50)->create(['workspace_id' => $this->company->workspace->id, 'base_unit_id' => unit('pcs')]);
    $this->company->post('products', ['name' => '51e'])->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');

    Subscription::factory()->create([
        'workspace_id' => $this->company->workspace->id, 'plan_id' => Plan::where('slug', 'starter')->value('id'), 'status' => 'active',
    ]);
    $this->company->post('products', ['name' => '51e'])->assertCreated();
});

test('le journal d\'audit garde l\'auteur et les valeurs avant et apres', function () {
    $id = $this->company->post('suppliers', ['name' => 'Avant'])->json('data.id');
    $this->company->put("suppliers/{$id}", ['name' => 'Apres']);
    $this->company->put("suppliers/{$id}", ['name' => 'Apres']); // aucun changement : aucune ligne
    $this->company->delete("suppliers/{$id}");

    $logs = DB::table('audit_logs')->where('auditable_id', $id)->orderBy('created_at')->get();

    expect($logs->pluck('event')->all())->toBe(['created', 'updated', 'deleted'])
        ->and($logs->pluck('auditable_type')->unique()->all())->toBe(['supplier'])
        ->and($logs->pluck('user_id')->unique()->all())->toBe([$this->company->members['owner']->id])
        ->and(json_decode($logs[1]->old_values, true))->toBe(['name' => 'Avant'])
        ->and(json_decode($logs[1]->new_values, true))->toBe(['name' => 'Apres'])
        ->and(json_decode($logs[1]->changed_attributes, true))->toBe(['name']);
});

test('les messages d\'erreur suivent la langue demandee', function () {
    $post = fn (string $locale) => test()->withHeader('Accept-Language', $locale)
        ->actingAs($this->company->members['owner'])
        ->postJson("/api/v1/workspaces/{$this->company->workspace->id}/products", ['name' => 'P', 'purchase_unit_id' => unit('ctn')])
        ->assertStatus(422)->json('errors.purchase_unit_id.0');

    expect($post('fr'))->toContain('conditionnements')
        ->and($post('ar'))->toContain('التعبئة')
        ->and($post('en'))->toContain('packaging');
});

test('la liste des espaces indique les permissions du membre', function () {
    $company = Company::create('staff');

    $permissions = fn (string $role) => $this->actingAs($company->members[$role])->getJson('/api/v1/workspaces')->assertOk()->json('workspaces.0.permissions');

    expect($permissions('staff'))->toContain('create_products')->not->toContain('delete_products')
        ->and($permissions('owner'))->toContain('delete_products');
});
