<?php

use App\Models\AuditLog;
use App\Models\Currency;
use App\Models\ExchangeRate;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Unit;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->a = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->b = Company::create();

    // Une fiche de chaque sorte dans l'entreprise A
    $this->ids = [
        'suppliers' => $this->a->post('suppliers', ['name' => 'Fournisseur A', 'contacts' => [['name' => 'Li']]])->json('data.id'),
        'products' => boxedProduct($this->a, ['variants' => [['name' => 'Rouge']]]),
        'categories' => $this->a->post('categories', ['name' => 'Montres'])->json('data.id'),
        'expense-categories' => $this->a->post('expense-categories', ['name' => 'Pourboires'])->json('data.id'),
        'units' => $this->a->post('units', ['name' => 'Sac', 'symbol' => 'sac', 'type' => 'count'])->json('data.id'),
        'currencies' => $this->a->post('currencies', ['code' => 'MAD', 'name' => 'Dirham marocain'])->json('data.id'),
        'exchange-rates' => $this->a->post('exchange-rates', ['currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '250', 'rate_date' => '2026-12-01'])->json('data.id'),
    ];
});

const RESOURCES = ['suppliers', 'products', 'categories', 'expense-categories', 'units', 'currencies', 'exchange-rates'];

test('une autre entreprise ne voit, ne modifie ni ne supprime aucune fiche', function (string $resource) {
    $id = $this->ids[$resource];
    expect($id)->not->toBeNull();

    $listed = collect($this->b->get($resource)->assertOk()->json('data'))->pluck('id');
    expect($listed)->not->toContain($id);

    if (in_array($resource, ['suppliers', 'products'], true)) {
        $this->b->get("{$resource}/{$id}")->assertNotFound();
    }
    if ($resource !== 'exchange-rates') {
        $this->b->put("{$resource}/{$id}", ['name' => 'Pirate'])->assertNotFound();
    }
    $this->b->delete("{$resource}/{$id}")->assertNotFound();

    // Intacte chez son proprietaire
    $mine = collect($this->a->get($resource)->assertOk()->json('data'))->firstWhere('id', $id);
    expect($mine)->not->toBeNull()->and($mine['name'] ?? '')->not->toBe('Pirate');
})->with(RESOURCES);

test('un membre d\'une autre entreprise est refuse sur toutes les routes de l\'espace', function (string $resource) {
    $intruder = $this->b->members['owner'];
    $url = "/api/v1/workspaces/{$this->a->workspace->id}/{$resource}";

    $this->actingAs($intruder)->getJson($url)->assertForbidden();
    $this->actingAs($intruder)->postJson($url, ['name' => 'X'])->assertForbidden();
    $this->actingAs($intruder)->deleteJson("{$url}/{$this->ids[$resource]}")->assertForbidden();
})->with(RESOURCES);

test('aucune relation ne peut designer une fiche d\'une autre entreprise', function () {
    $product = boxedProduct($this->b);

    $this->b->put("products/{$product}", ['category_id' => $this->ids['categories']])->assertJsonValidationErrorFor('category_id');
    $this->b->put("products/{$product}", ['supplier_id' => $this->ids['suppliers']])->assertJsonValidationErrorFor('supplier_id');
    $this->b->get('products?supplier_id=' . $this->ids['suppliers'])->assertJsonValidationErrorFor('supplier_id');
    $this->b->put("products/{$product}", ['sale_unit_id' => $this->ids['units']])->assertJsonValidationErrorFor('sale_unit_id');
    $this->b->put("products/{$product}", ['packagings' => [['unit_id' => $this->ids['units'], 'quantity' => '5']]])->assertJsonValidationErrorFor('packagings.0.unit_id');
    $this->b->post('suppliers', ['name' => 'F', 'preferred_currency_id' => $this->ids['currencies']])->assertJsonValidationErrorFor('preferred_currency_id');
    $this->b->post('exchange-rates', ['currency_id' => $this->ids['currencies'], 'rate_type' => 'actual', 'rate' => '1', 'rate_date' => '2026-12-01'])->assertJsonValidationErrorFor('currency_id');
    $this->b->get('products?category_id=' . $this->ids['categories'])->assertJsonValidationErrorFor('category_id');
    $this->b->post("products/{$this->ids['products']}/cost-preview", ['quantity' => '1', 'unit_id' => unit('pcs'), 'total' => '1', 'currency_id' => currency('DZD')])->assertNotFound();
    $this->b->get('exchange-rates/convert?amount=1&from=' . $this->ids['currencies'] . '&to=' . currency('DZD'))->assertJsonValidationErrorFor('from');
});

test('les listes deroulantes ne contiennent que les fiches de l\'entreprise', function () {
    $this->b->post('suppliers', ['name' => 'Fournisseur B'])->assertCreated();

    $this->a->get('suppliers/options', 'staff')->assertOk()->assertJsonPath('data.*.name', ['Fournisseur A']);
    $this->b->get('suppliers/options')->assertOk()->assertJsonPath('data.*.name', ['Fournisseur B']);
    $this->a->get('suppliers/options', 'accountant')->assertForbidden();

    $product = boxedProduct($this->b);
    $this->a->get('products/options', 'staff')->assertOk()->assertJsonPath('data.*.id', [$this->ids['products']]);
    $this->b->get('products/options?search=montre')->assertOk()->assertJsonPath('data.*.id', [$product])->assertJsonPath('data.0.packagings.0.unit_id', unit('ctn'));
    $this->b->get('products/options?search=introuvable')->assertOk()->assertJsonCount(0, 'data');
    $this->a->get('products/options', 'accountant')->assertForbidden();
});

test('le contact ou la variante d\'une autre fiche ne peut pas etre reprise', function () {
    $contact = $this->a->get("suppliers/{$this->ids['suppliers']}")->json('data.contacts.0.id');
    $variant = $this->a->get("products/{$this->ids['products']}")->json('data.variants.0.id');

    foreach ([$this->a, $this->b] as $company) { // meme refus a l'interieur de l'entreprise A
        $company->post('suppliers', ['name' => 'Autre', 'contacts' => [['id' => $contact, 'name' => 'Vole']]])->assertJsonValidationErrorFor('contacts.0.id');
        $company->post('products', ['name' => 'Autre', 'variants' => [['id' => $variant, 'name' => 'Vole']]])->assertJsonValidationErrorFor('variants.0.id');
    }

    expect($this->a->get("suppliers/{$this->ids['suppliers']}")->json('data.contacts.0.name'))->toBe('Li')
        ->and($this->a->get('suppliers')->json('meta.total'))->toBe(1); // rien n'a ete cree a moitie
});

test('PostgreSQL refuse lui-meme un lien entre deux entreprises', function (string $column, string $resource, string $constraint) {
    $product = boxedProduct($this->b);

    expect(fn () => DB::table('products')->where('id', $product)->update([$column => $this->ids[$resource]]))
        ->toThrow(QueryException::class, $constraint);
})->with([
    ['category_id', 'categories', 'products_category_same_workspace'],
    ['supplier_id', 'suppliers', 'products_supplier_same_workspace'],
]);

test('les taux d\'une entreprise n\'entrent jamais dans les calculs d\'une autre', function () {
    $this->b->get('exchange-rates/convert?amount=1&from=' . currency('EUR') . '&to=' . currency('DZD'))
        ->assertStatus(422)->assertJsonPath('error.code', 'RATE_MISSING');
});

test('deux entreprises peuvent utiliser les memes codes et noms', function () {
    foreach ([$this->a, $this->b] as $company) {
        $company->post('suppliers', ['name' => 'F', 'code' => 'F-1'])->assertCreated();
        $company->post('products', ['name' => 'P', 'code' => 'P-1', 'barcode' => '6130000000017', 'variants' => [['name' => 'V', 'code' => 'V-1']]])->assertCreated();
        $company->post('categories', ['name' => 'Sacs'])->assertCreated();
        $company->post('expense-categories', ['name' => 'Taxi'])->assertCreated();
        $company->post('units', ['name' => 'Rouleau', 'symbol' => 'rl', 'type' => 'count'])->assertCreated();
        $company->post('currencies', ['code' => 'TND', 'name' => 'Dinar tunisien'])->assertCreated();
    }
});

test('sans espace de travail etabli, lire des donnees d\'entreprise echoue au lieu de tout renvoyer', function (string $model) {
    app()->forgetInstance('current_workspace_id');
    config(['workspace.id' => null]);

    expect(fn () => $model::query()->count())->toThrow(LogicException::class);
})->with([Supplier::class, Product::class, ProductCategory::class, ExchangeRate::class, AuditLog::class]);

test('sans espace de travail etabli, seules les references communes sont visibles', function (string $model) {
    app()->forgetInstance('current_workspace_id');
    config(['workspace.id' => null]);

    expect($model::query()->whereNotNull('workspace_id')->count())->toBe(0)
        ->and($model::query()->count())->toBeGreaterThan(0);
})->with([Currency::class, Unit::class, ExpenseCategory::class]);

test('une ecriture dans un autre espace est refusee par le modele', function () {
    $supplier = Supplier::withoutGlobalScope('workspace')->findOrFail($this->ids['suppliers']);
    app()->instance('current_workspace_id', $this->b->workspace->id);

    expect(fn () => $supplier->update(['name' => 'Pirate']))->toThrow(LogicException::class)
        ->and(fn () => $supplier->delete())->toThrow(LogicException::class)
        ->and(fn () => Supplier::create(['workspace_id' => $this->a->workspace->id, 'code' => 'X', 'name' => 'X']))->toThrow(LogicException::class);
});

const READ_ONLY = [200, 403, 403, 403];
const NO_ACCESS = [403, 403, 403, 403];
const FULL_ACCESS = [200, 201, 200, 204];
const KEEP = [200, 201, 200, 403]; // tout sauf la suppression definitive

test('les permissions de chaque role s\'appliquent cote serveur', function (string $role, array $expected) {
    $body = ['name' => 'Essai', 'code' => 'ESS', 'symbol' => 'ess', 'type' => 'count',
        'currency_id' => currency('USD'), 'rate_type' => 'actual', 'rate' => '230', 'rate_date' => '2026-12-01'];

    foreach (RESOURCES as $resource) {
        [$read, $create, $update, $delete] = $expected[$resource];
        $path = "{$resource}/{$this->ids[$resource]}";
        $data = $resource === 'currencies' ? ['code' => 'QAR', 'name' => 'Riyal'] : $body;

        expect($this->a->get($resource, $role)->status())->toBe($read, "{$role} lit {$resource}")
            ->and($this->a->post($resource, $data, $role)->status())->toBe($create, "{$role} cree {$resource}")
            // Un taux enregistre ne se modifie jamais, quel que soit le role
            ->and($this->a->put($path, ['name' => 'Y'], $role)->status())->toBe($resource === 'exchange-rates' ? 405 : $update, "{$role} modifie {$resource}")
            ->and($this->a->delete($path, $role)->status())->toBe($delete, "{$role} supprime {$resource}");
    }
})->with([
    'owner' => ['owner', array_fill_keys(RESOURCES, FULL_ACCESS)],
    'admin' => ['admin', array_fill_keys(RESOURCES, FULL_ACCESS)],
    'manager' => ['manager', [...array_fill_keys(RESOURCES, FULL_ACCESS), 'suppliers' => KEEP, 'products' => KEEP]],
    'staff' => ['staff', [...array_fill_keys(RESOURCES, READ_ONLY), 'suppliers' => KEEP, 'products' => KEEP, 'categories' => FULL_ACCESS]],
    'accountant' => ['accountant', [
        ...array_fill_keys(RESOURCES, READ_ONLY),
        'suppliers' => NO_ACCESS, 'products' => NO_ACCESS, 'categories' => NO_ACCESS,
        'currencies' => FULL_ACCESS, 'exchange-rates' => FULL_ACCESS,
    ]],
]);

test('le role staff gere fournisseurs et produits, sans recevoir d\'autre droit', function () {
    $supplier = $this->a->post('suppliers', ['name' => 'Saisi par un employe', 'contacts' => [['name' => 'Li']]], 'staff')->assertCreated()->json('data.id');
    $product = $this->a->post('products', ['name' => 'Sac', 'supplier_id' => $supplier, 'variants' => [['name' => 'Noir']]], 'staff')->assertCreated()->json('data.id');
    $this->a->put("suppliers/{$supplier}", ['is_active' => false], 'staff')->assertOk(); // archivage
    $this->a->put("products/{$product}", ['is_active' => false], 'staff')->assertOk();

    $granted = Role::where('name', 'staff')->whereNull('workspace_id')->sole()->permissions->pluck('name')->sort()->values()->all();
    expect($granted)->toBe([
        'create_expenses', 'create_products', 'create_purchases', 'create_sales', 'create_suppliers',
        'edit_expenses', 'edit_products', 'edit_purchases', 'edit_sales', 'edit_suppliers',
        'manage_customers', 'manage_ocr', 'manage_product_variants', 'receive_purchases',
        'use_ai_extraction', 'use_voice_assistant',
        'view_ai_usage', 'view_dashboard', 'view_expenses', 'view_inventory', 'view_low_stock_alerts', 'view_products',
        'view_purchases', 'view_reports', 'view_sales', 'view_suppliers', 'view_trips', 'view_users', 'view_workspace',
    ]);
});

test('un membre desactive perd immediatement l\'acces', function () {
    $this->a->get('suppliers', 'staff')->assertOk();
    DB::table('workspace_members')->where('user_id', $this->a->members['staff']->id)->update(['status' => 'inactive']);
    $this->a->get('suppliers', 'staff')->assertForbidden();
});

test('toute route d\'un espace exige connexion, appartenance et permission declaree', function () {
    // Listes communes sans donnee d'entreprise sensible, et routes dont le controleur verifie lui-meme le role
    $withoutPermission = [
        'currencies.index', 'payment-methods.index', 'units.index',
        'workspaces.show', 'workspaces.destroy', 'workspaces.switch',
        // Chacun lit et regle ses propres notifications : NotificationTest verifie que celles d'un autre restent fermees
        'workspaces.notifications.index', 'workspaces.notifications.count', 'workspaces.notifications.read', 'workspaces.notifications.read-all',
        'workspaces.notifications.preferences', 'workspaces.notifications.preferences.update',
    ];

    $routes = collect(Route::getRoutes())->filter(fn ($route) => str_starts_with($route->uri(), 'api/v1/workspaces/{workspace}'));
    expect($routes->count())->toBeGreaterThan(40);

    foreach ($routes as $route) {
        $middleware = $route->gatherMiddleware();
        expect($middleware)->toContain('auth:sanctum', 'active', 'verified', 'tenant', 'workspace');

        if (!in_array($route->getName(), $withoutPermission, true)) {
            expect(collect($middleware)->contains(fn ($m) => str_starts_with($m, 'permission:')))->toBeTrue($route->getName());
        }
    }

    // Hors d'un espace, un identifiant d'espace n'est accepte que par l'administration de la plateforme
    $elsewhere = collect(Route::getRoutes())->filter(fn ($route) => preg_match('~^api/v1/(?!workspaces/).*\{workspace\}~', $route->uri()));
    foreach ($elsewhere as $route) {
        expect($route->uri())->toStartWith('api/v1/admin/')
            ->and($route->gatherMiddleware())->toContain('auth:sanctum', 'active', 'verified', 'superadmin');
    }
});

test('tout modele portant workspace_id est cloisonne, ou explicitement en attente de son module', function () {
    // A reduire a chaque phase : ces modeles n'ont encore aucune route
    $pending = ['ExchangeRateNotebook', 'UsageTracking'];
    // Lus avant que l'espace soit etabli, ou toujours a travers l'espace lui-meme
    $throughWorkspace = ['Role', 'Subscription', 'User', 'WorkspaceInvitation', 'WorkspaceMember', 'WorkspaceSetting'];

    // Ecrits par l'administration ; le commercant n'atteint que les demandes de son espace, filtrees par le controleur
    $platform = ['PlatformLog', 'SupportAccess'];

    $unscoped = collect(glob(app_path('Models/*.php')))
        ->map(fn (string $file) => basename($file, '.php'))
        ->filter(function (string $name) {
            $model = new ("App\\Models\\{$name}")();

            return in_array('workspace_id', [...$model->getFillable(), ...Schema::getColumnListing($model->getTable())], true)
                && !$model->hasGlobalScope('workspace');
        });

    expect($unscoped->values()->all())->toEqualCanonicalizing([...$pending, ...$throughWorkspace, ...$platform]);
});
