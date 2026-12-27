<?php

use App\Demo\DemoAccounts;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(fn () => Storage::fake('local'));

/** @return array<string, string> adresse => mot de passe, lus dans le fichier local */
function demoPasswords(): array
{
    preg_match_all('/(\S+@\S+)\s+\| (.+)/', Storage::disk('local')->get(DemoAccounts::FILE), $lines);

    return array_combine($lines[1], array_map('trim', $lines[2]));
}

/** @return array<string, int> nombre de lignes par table */
function demoCounts(): array
{
    $tables = ['users', 'workspaces', 'workspace_members', 'suppliers', 'products', 'trips', 'trip_budgets', 'exchange_rates', 'currency_exchanges', 'purchases', 'purchase_items', 'purchase_payments', 'roles', 'audit_logs'];

    return array_combine($tables, array_map(fn (string $table) => DB::table($table)->count(), $tables));
}

it('creates one verified account per role with its own strong password', function () {
    expect(Artisan::call('demo:setup'))->toBe(0);
    $passwords = demoPasswords();

    expect(array_unique($passwords))->toHaveCount(count(DemoAccounts::MEMBERS));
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
        ->and($purchases['DEMO-A2'])->status->toBe('ordered')->total_amount->toBe('3560.000000')->balance_due->toBe('960.000000')
        ->and($purchases['DEMO-A3'])->currency_id->not->toBe($purchases['DEMO-A2']->currency_id)->paid_amount->toBe('0.000000');

    // 485 EUR de frais : 25 000 + 121 250 DZD pour 400 montres, soit 365,625 DZD piece
    $watches = DB::table('expense_allocations')->join('purchase_items', 'purchase_items.id', '=', 'purchase_item_id')
        ->where('purchase_id', $purchases['DEMO-A1']->id)->sum('allocated_amount');
    expect($watches)->toBe('121250.000000')
        ->and(DB::table('expenses')->pluck('status', 'code')->all())->toMatchArray(['DEMO-D1' => 'approved', 'DEMO-D7' => 'submitted', 'DEMO-D8' => 'approved'])
        ->and(DB::table('expenses')->whereNotNull('allocation_issue')->count())->toBe(0);
});
