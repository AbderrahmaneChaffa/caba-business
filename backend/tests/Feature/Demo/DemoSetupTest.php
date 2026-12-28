<?php

use App\Demo\DemoAccounts;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    Storage::fake('local');
    Storage::fake('private');
    Storage::fake('media');
});

/** @return array<string, string> adresse => mot de passe, lus dans le fichier local */
function demoPasswords(): array
{
    preg_match_all('/(\S+@\S+)\s+\| (.+)/', Storage::disk('local')->get(DemoAccounts::FILE), $lines);

    return array_combine($lines[1], array_map('trim', $lines[2]));
}

/** @return array<string, int> nombre de lignes par table */
function demoCounts(): array
{
    $tables = ['users', 'workspaces', 'workspace_members', 'suppliers', 'products', 'trips', 'trip_budgets', 'exchange_rates', 'currency_exchanges', 'purchases', 'purchase_items', 'purchase_payments', 'roles', 'audit_logs', 'platform_logs', 'announcements', 'support_accesses', 'subscriptions', 'warehouses', 'purchase_receptions', 'inventory_batches', 'stock_movements', 'inventory_adjustments', 'inventory_transfers', 'customers', 'sales', 'sale_items', 'sale_payments', 'sale_returns', 'invoices', 'product_prices', 'payment_proofs', 'notifications', 'stores', 'listings', 'product_images'];

    return array_combine($tables, array_map(fn (string $table) => DB::table($table)->count(), $tables));
}

it('creates one verified account per role with its own strong password', function () {
    expect(Artisan::call('demo:setup'))->toBe(0);
    $passwords = demoPasswords();

    expect(array_unique($passwords))->toHaveCount(1 + count(DemoAccounts::MEMBERS));
    foreach (DemoAccounts::MEMBERS as $role => [, $email]) {
        $user = User::where('email', $email)->sole();
        expect($email)->toEndWith('.test')
            ->and(strlen($passwords[$email]))->toBeGreaterThan(20)
            ->and(Hash::check($passwords[$email], $user->password))->toBeTrue()
            ->and($user->hasVerifiedEmail())->toBeTrue()
            ->and($user->workspaceMemberships()->sole()->role->name)->toBe($role);
        $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $passwords[$email]])->assertOk();
    }
    expect(Artisan::output())->not->toContain(reset($passwords));
});

it('creates a platform administrator outside every workspace, with two-factor set up at first login', function () {
    expect(Artisan::call('demo:code'))->toBe(1);
    Artisan::call('demo:setup');
    [$name, $email] = DemoAccounts::SUPER_ADMIN;
    $admin = User::where('email', $email)->sole();
    expect($admin->is_super_admin)->toBeTrue()->and($admin->hasTwoFactor())->toBeFalse()
        ->and($admin->workspaceMemberships()->count())->toBe(0)
        ->and(User::where('is_super_admin', true)->count())->toBe(1);

    $token = $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => demoPasswords()[$email]])->assertOk()->json('token');
    $this->withToken($token)->getJson('/api/v1/admin/overview')->assertForbidden()->assertJsonPath('error.code', 'TWO_FACTOR_REQUIRED');
    $this->withToken($token)->postJson('/api/v1/user/two-factor', ['password' => demoPasswords()[$email]])->assertOk();
    Artisan::call('demo:code');
    $this->withToken($token)->postJson('/api/v1/user/two-factor/confirm', ['code' => trim(Artisan::output())])->assertOk();
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/admin/overview')->assertOk()->assertJsonPath('data.workspaces.by_status.suspended', 1);

    Artisan::call('demo:setup', ['--reset-passwords' => true]);
    expect($admin->refresh()->hasTwoFactor())->toBeFalse();
});

it('changes nothing when run again, not even the passwords', function () {
    Artisan::call('demo:setup');
    [$counts, $passwords] = [demoCounts(), demoPasswords()];

    expect(Artisan::call('demo:setup'))->toBe(0)
        ->and(Artisan::output())->toContain('0 element(s)')
        ->and(demoCounts())->toBe($counts)
        ->and(demoPasswords())->toBe($passwords);
});

it('replaces the passwords and closes the sessions on request only', function () {
    Artisan::call('demo:setup');
    $before = demoPasswords();
    $owner = User::where('email', DemoAccounts::MEMBERS['owner'][1])->sole();
    $owner->createToken('test');

    Artisan::call('demo:setup', ['--reset-passwords' => true]);
    $after = demoPasswords();

    expect(array_intersect($before, $after))->toBe([])
        ->and(Hash::check($after[$owner->email], $owner->fresh()->password))->toBeTrue()
        ->and($owner->tokens()->count())->toBe(0);
});

it('leaves the other workspaces untouched', function () {
    $company = Company::create();
    $company->post('suppliers', ['name' => 'Fournisseur personnel'])->assertCreated();

    Artisan::call('demo:setup');

    $demo = Workspace::where('name', DemoAccounts::WORKSPACE)->sole();
    expect(DB::table('suppliers')->where('workspace_id', $company->workspace->id)->pluck('name')->all())->toBe(['Fournisseur personnel'])
        ->and(DB::table('trips')->where('workspace_id', '!=', $demo->id)->count())->toBe(0)
        ->and($demo->members()->where('user_id', $company->members['owner']->id)->exists())->toBeFalse();
});

it('refuses to run anywhere but in local and test environments', function (string $environment) {
    app()->detectEnvironment(fn () => $environment);

    expect(Artisan::call('demo:setup'))->toBe(1)
        ->and(User::where('email', 'like', '%@demo.caba.test')->exists())->toBeFalse();
    Storage::disk('local')->assertMissing(DemoAccounts::FILE);
})->with(['production', 'staging', 'inconnu']);

it('follows the reference scenario of the specifications', function () {
    Artisan::call('demo:setup');
    $purchases = DB::table('purchases')->orderBy('code')->get()->keyBy('code');

    // 10 cartons de 40 montres a 100 EUR, au taux de 250 obtenu pour le voyage
    expect($purchases['DEMO-A1'])->status->toBe('received')->exchange_rate->toBe('250.00000000')
        ->total_amount_dzd->toBe('25000.000000')->balance_due->toBe('0.000000')
        ->and($purchases['DEMO-A2'])->status->toBe('partial')->total_amount->toBe('3560.000000')->balance_due->toBe('960.000000')
        ->and($purchases['DEMO-A3'])->currency_id->not->toBe($purchases['DEMO-A2']->currency_id)->paid_amount->toBe('0.000000');

    // 485 EUR de frais : 25 000 + 121 250 DZD pour 400 montres, soit 365,625 DZD piece
    $watches = DB::table('expense_allocations')->join('purchase_items', 'purchase_items.id', '=', 'purchase_item_id')
        ->where('purchase_id', $purchases['DEMO-A1']->id)->sum('allocated_amount');
    expect($watches)->toBe('121250.000000')
        ->and(DB::table('expenses')->pluck('status', 'code')->all())->toMatchArray(['DEMO-D1' => 'approved', 'DEMO-D7' => 'submitted', 'DEMO-D8' => 'approved'])
        ->and(DB::table('expenses')->whereNotNull('allocation_issue')->count())->toBe(0);
});

it('shows goods in two places, some on their way, some damaged and some still expected', function () {
    Artisan::call('demo:setup');
    $stock = DB::table('inventory_batches')->join('products', 'products.id', '=', 'product_id')->join('warehouses', 'warehouses.id', '=', 'warehouse_id')
        ->where('quantity_remaining', '>', 0)->groupBy('products.code', 'warehouses.is_default', 'inventory_batches.status')
        ->selectRaw("products.code || case when is_default then ' depot ' else ' boutique ' end || inventory_batches.status as place, sum(quantity_remaining)::int as quantity")->pluck('quantity', 'place')->sortKeys()->all();

    expect($stock)->toBe([
        'COQUE depot active' => 800, 'ECOUTEUR boutique in_transit' => 100, 'ECOUTEUR depot active' => 450, 'MONTRE boutique active' => 117, 'MONTRE depot active' => 101,
    ])->and(DB::table('inventory_batches')->where('landed_unit_cost', '365.625')->sum('quantity_remaining'))->toBe('218.000000')
        ->and((int) DB::table('purchase_items')->join('purchases', 'purchases.id', '=', 'purchase_id')->where('purchases.code', 'DEMO-A2')->sum(DB::raw('quantity_base - quantity_received')))->toBe(400);
});

it('sells the watches for cash, on credit and with a return, at their exact landed cost', function () {
    Artisan::call('demo:setup');
    $sales = DB::table('sales')->orderBy('code')->get()->keyBy('code');

    // 80 montres vendues 500, 4 rendues et remboursees : 76 x (500 - 365,625)
    expect($sales['DEMO-V1'])->returned_amount->toBe('2000.000000')->balance_due->toBe('0.000000')->gross_profit->toBe('10212.500000')
        ->and($sales['DEMO-V2'])->customer_id->toBeNull()->balance_due->toBe('0.000000')
        // 100 a 520, 2 000 de remise, 20 000 verses : le reste est en retard
        ->and($sales['DEMO-V3'])->revenue->toBe('50000.000000')->gross_profit->toBe('13437.500000')->balance_due->toBe('30000.000000')
        ->and($sales['DEMO-V4'])->status->toBe('confirmed')
        ->and($sales['DEMO-V5'])->status->toBe('draft');
});

it('invoices the professional customers in order and corrects the return with a credit note', function () {
    Artisan::call('demo:setup');
    $rows = DB::table('invoices')->join('sales', 'sales.id', '=', 'sale_id')->orderBy('invoices.kind', 'desc')->orderBy('sequence')
        ->selectRaw("sales.code || ' ' || kind || ' ' || sequence as name, invoices.total_amount")->pluck('total_amount', 'name')->all();

    expect($rows)->toBe([
        'DEMO-V1 invoice 1' => '40000.000000', 'DEMO-V3 invoice 2' => '50000.000000', 'DEMO-V4 invoice 3' => '107500.000000', 'DEMO-V1 credit_note 1' => '2000.000000',
    ])->and(DB::table('invoices')->whereRaw("content::text not like '%fictive%'")->count())->toBe(0);
});

it('shows decided prices, a product still waiting for one, and a trip that has not paid for itself yet', function () {
    Artisan::call('demo:setup');
    $prices = DB::table('product_prices')->join('products', 'products.id', '=', 'product_id')->join('units', 'units.id', '=', 'product_prices.unit_id')->whereNull('ended_at')
        ->selectRaw("products.code || ' ' || units.symbol as name, price, unit_cost_dzd")->orderBy('name')->get()->keyBy('name');
    expect($prices->keys()->all())->toBe(['COQUE ctn', 'COQUE pcs', 'ECOUTEUR pcs', 'MONTRE ctn', 'MONTRE pcs'])
        ->and($prices['MONTRE pcs'])->price->toBe('550.000000')->unit_cost_dzd->toBe('365.625000');

    $token = $this->postJson('/api/v1/auth/login', ['email' => DemoAccounts::MEMBERS['accountant'][1], 'password' => demoPasswords()[DemoAccounts::MEMBERS['accountant'][1]]])->assertOk()->json('token');
    $path = '/api/v1/workspaces/' . Workspace::where('name', DemoAccounts::WORKSPACE)->sole()->id;
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson("{$path}/prices")->assertOk()->assertJsonPath('counts.missing', 1)->assertJsonPath('counts.loss', 0);
    // 89 950 DZD encaisses ou dus pour 146 250 DZD depenses, et 218 montres encore a vendre au prix du carton
    $this->withToken($token)->getJson("{$path}/profitability/trips?search=DEMO-IST")->assertOk()
        ->assertJsonPath('data.0.revenue', '89950.000000')->assertJsonPath('data.0.total_cost', '146250.000000')
        ->assertJsonPath('data.0.remaining_quantity', '218.000000')->assertJsonPath('data.0.expected_revenue', '113905.000000');
});

it('completes a workspace installed before the stock module', function () {
    Artisan::call('demo:setup');
    $demo = Workspace::where('name', DemoAccounts::WORKSPACE)->sole();
    // Etat d'avant le module : des achats, aucune ligne de stock
    withoutTriggers();
    foreach (['invoices', 'sale_return_batches', 'sale_return_items', 'sale_returns', 'sale_item_batches', 'sale_payments', 'sale_items', 'sales', 'customers', 'stock_movements', 'inventory_batches', 'inventory_adjustments', 'inventory_transfers', 'purchase_reception_items', 'purchase_receptions', 'warehouses'] as $table) {
        DB::table($table)->where('workspace_id', $demo->id)->delete();
    }
    DB::statement("do $$ begin set local session_replication_role = origin; end $$");
    DB::table('purchase_items')->where('workspace_id', $demo->id)->update(['quantity_received' => 0]);
    DB::table('purchases')->where('code', 'DEMO-A2')->update(['status' => 'ordered']);

    expect(Artisan::call('demo:setup'))->toBe(0)->and(DB::table('inventory_batches')->sum('quantity_remaining'))->toBe('1568.000000');
});

it('tells each member what awaits them, once', function () {
    $this->travelTo(now('Africa/Algiers')->setTime(10, 0));
    Artisan::call('demo:setup');
    $received = fn (string $role) => DB::table('notifications')->join('users', 'users.id', '=', 'notifications.user_id')
        ->where('email', DemoAccounts::MEMBERS[$role][1])->orderBy('type')->pluck('type')->unique()->values()->all();

    expect($received('owner'))->toBe(['expense_submitted', 'late_customers', 'low_stock', 'store_status'])
        ->and($received('accountant'))->toBe(['expense_submitted', 'late_customers'])
        ->and($received('staff'))->not->toContain('late_customers', 'expense_submitted');

    $count = DB::table('notifications')->count();
    $this->artisan('notifications:daily')->assertSuccessful();
    expect(DB::table('notifications')->count())->toBe($count);
});

it('opens a public store on the demo products, one of them sold out', function () {
    SystemSetting::store(['market_open' => true]);
    Artisan::call('demo:setup');

    $home = $this->getJson('/api/v1/market/home')->assertOk();
    expect($home->json('data.stores.*.slug'))->toBe(['caba-demo'])->and($home->json('data.promotions'))->toHaveCount(1);
    $offers = collect($this->getJson('/api/v1/market/listings')->json('data'))->pluck('availability', 'title');
    expect($offers)->toHaveCount(4)->and($offers['Lampe de bureau LED orientable'])->toBe('out')->and($offers['Coque de téléphone souple'])->toBe('in_stock');
});
