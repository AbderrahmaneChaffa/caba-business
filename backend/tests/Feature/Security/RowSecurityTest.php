<?php

use App\Models\Supplier;
use App\Support\DatabaseGuard;
use App\Support\RowSecurity;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

require_once __DIR__ . '/../Catalog/helpers.php';

/** Travaille comme une requete ouverte dans cet espace, sans aucun filtre de l'application. */
function inside(?string $workspaceId, Closure $work): mixed
{
    app()->instance('current_workspace_id', $workspaceId);
    try {
        return $work();
    } finally {
        app()->instance('current_workspace_id', null);
    }
}

beforeEach(function () {
    $this->ours = Company::create('admin', 'owner');
    $this->theirs = Company::create('admin');
    supplier($this->ours, 'Le notre');
    supplier($this->theirs, 'Le leur');
    app()->instance('current_workspace_id', null);
});

test('toute table qui porte un espace est protegee par la base', function () {
    // Comptes et journaux de la plateforme : voir la migration
    $platform = ['activity_log', 'model_has_roles', 'platform_logs', 'users'];
    $open = DB::table('pg_class')->join('pg_attribute', 'pg_attribute.attrelid', '=', 'pg_class.oid')
        ->where('pg_class.relkind', 'r')->whereRaw("pg_class.relnamespace = 'public'::regnamespace")
        ->where('pg_attribute.attname', 'workspace_id')->where('pg_attribute.attisdropped', false)
        ->whereRaw("not (pg_class.relrowsecurity and exists (select 1 from pg_policies where tablename = relname and policyname = 'workspace_rows'))")
        ->orderBy('relname')->pluck('relname')->all();

    expect($open)->toBe($platform);
});

test('l application travaille sous un role sans privilege', function () {
    $session = DB::selectOne('select current_user as role, rolsuper, rolbypassrls, rolcreaterole from pg_roles where rolname = current_user');

    expect($session->role)->toBe(DatabaseGuard::ROLE)
        ->and($session->rolsuper || $session->rolbypassrls || $session->rolcreaterole)->toBeFalse()
        // Hors d'un espace, l'administration et les taches planifiees voient tout
        ->and(DB::table('suppliers')->count())->toBe(2);
});

test('une requete qui oublie de filtrer ne voit, ne modifie et ne supprime que son espace', function () {
    $foreign = DB::table('suppliers')->where('name', 'Le leur')->value('id');

    inside($this->ours->workspace->id, function () use ($foreign) {
        expect(DB::table('suppliers')->pluck('name')->all())->toBe(['Le notre'])
            ->and(DB::table('workspaces')->pluck('id')->all())->toBe([$this->ours->workspace->id])
            ->and(DB::table('suppliers')->where('id', $foreign)->exists())->toBeFalse()
            ->and(DB::table('suppliers')->update(['notes' => 'tous']))->toBe(1)
            ->and(DB::table('suppliers')->where('id', $foreign)->delete())->toBe(0)
            ->and(Supplier::withoutGlobalScope('workspace')->find($foreign))->toBeNull();
    });

    expect(DB::table('suppliers')->where('id', $foreign)->first(['name', 'notes']))->toEqual((object) ['name' => 'Le leur', 'notes' => null]);
});

test('ecrire dans un autre espace, ou y deplacer une ligne, est refuse par la base', function (Closure $write) {
    $blocked = fn () => DB::transaction(fn () => inside($this->ours->workspace->id, fn () => $write($this->theirs->workspace->id)));

    expect($blocked)->toThrow(QueryException::class, 'row-level security');
})->with([
    'creer' => [fn (string $theirs) => DB::table('product_categories')->insert(['workspace_id' => $theirs, 'name' => 'Intrus'])],
    'deplacer' => [fn (string $theirs) => DB::table('suppliers')->update(['workspace_id' => $theirs])],
]);

test('les listes communes se lisent partout et ne se modifient d aucun espace', function () {
    inside($this->ours->workspace->id, function () {
        expect(DB::table('currencies')->whereNull('workspace_id')->count())->toBeGreaterThan(0)
            ->and(DB::table('currencies')->whereNull('workspace_id')->update(['name' => 'Pirate']))->toBe(0)
            ->and(DB::table('roles')->whereNull('workspace_id')->delete())->toBe(0);
    });
});

test('l espace en cours est remis en place apres une transaction annulee', function () {
    inside($this->ours->workspace->id, function () {
        // Premiere requete de cet espace a l'interieur de la transaction : PostgreSQL annule aussi son reglage
        rescue(fn () => DB::transaction(function () {
            expect(DB::table('suppliers')->count())->toBe(1);
            throw new RuntimeException('annule');
        }), report: false);

        expect(DB::table('suppliers')->pluck('name')->all())->toBe(['Le notre']);
    });
});

test('une connexion sans reglage ne voit rien', function () {
    // Connexion directe au role de l'application, sans passer par elle
    $pdo = DB::connection()->getPdo();
    $pdo->exec("set local role " . DatabaseGuard::ROLE);
    $pdo->exec("select set_config('app.workspace_id', '', true)");

    expect((int) $pdo->query('select count(*) from suppliers')->fetchColumn())->toBe(0)
        ->and((int) $pdo->query('select count(*) from workspaces')->fetchColumn())->toBe(0);
});

test('une route qui oublierait tout filtre ne laisse rien fuir', function () {
    Route::middleware(['api', 'auth:sanctum', 'tenant', 'workspace'])->get('api/v1/workspaces/{workspace}/oubli', fn () => DB::table('suppliers')->pluck('name'));

    expect($this->ours->get('oubli')->assertOk()->json())->toBe(['Le notre'])
        ->and($this->theirs->get('oubli')->assertOk()->json())->toBe(['Le leur']);
});

test('proteger puis liberer une table la rend comme avant', function () {
    DB::statement('create table essai (id int, workspace_id uuid)');
    RowSecurity::protectShared('essai');
    expect(DB::table('pg_policies')->where('tablename', 'essai')->count())->toBe(2);
    RowSecurity::release('essai');
    expect(DB::table('pg_policies')->where('tablename', 'essai')->count())->toBe(0)
        ->and(DB::table('pg_class')->where('relname', 'essai')->value('relrowsecurity'))->toBeFalse();
});
