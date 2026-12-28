<?php

use App\Models\Announcement;
use App\Models\Plan;
use App\Models\PlatformLog;
use App\Models\Subscription;
use App\Models\SupportAccess;
use App\Models\SystemSetting;
use App\Models\User;
use App\Notifications\ResetPassword;
use App\Notifications\SupportAccessRequested;
use App\Notifications\VerifyEmail;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;

require_once __DIR__ . '/../Catalog/helpers.php';
require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    Notification::fake();
    [$this->admin, $this->token] = superAdmin();
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->plan = Plan::where('slug', 'starter')->sole();
    $this->subscription = Subscription::factory()->create(['workspace_id' => $this->company->workspace->id, 'plan_id' => $this->plan->id, 'status' => 'active', 'ends_at' => now()->addMonth()]);
    $this->space = "admin/workspaces/{$this->company->workspace->id}";
    $this->as = fn (string $method, string $path, array $data = []) => bearer($this->token, $method, $path, $data);
});

/** Toutes les routes d'administration, avec un identifiant quelconque. @return list<array{string, string}> */
function adminRoutes(): array
{
    return collect(Route::getRoutes())->filter(fn ($route) => str_starts_with($route->uri(), 'api/v1/admin'))
        ->flatMap(fn ($route) => collect($route->methods())->reject(fn ($method) => in_array($method, ['HEAD', 'PATCH'], true))
            ->map(fn ($method) => [$method, preg_replace('/\{\w+\}/', (string) Str::uuid(), substr($route->uri(), 7))]))->values()->all();
}

test('aucun role d un espace n atteint l administration, ni un visiteur, ni un SuperAdmin sans code', function () {
    $routes = adminRoutes();
    expect(count($routes))->toBeGreaterThan(25);
    $withoutCode = $this->admin->createToken('sans code')->plainTextToken;

    foreach ($routes as [$method, $path]) {
        cache()->flush();
        bearer('', $method, $path)->assertUnauthorized();
        foreach ($this->company->members as $role => $member) {
            // Un jeton de commercant, meme ouvert avec un code, ne suffit pas
            $token = $member->createToken('test', ['*', 'two-factor'])->plainTextToken;
            expect(bearer($token, $method, $path)->json('error.code'))->toBe('ACCESS_DENIED', "{$role} : {$method} {$path}");
        }
        expect(bearer($withoutCode, $method, $path)->json('error.code'))->toBe('TWO_FACTOR_REQUIRED', "{$method} {$path}");
    }
});

test('le SuperAdmin n est membre d aucun espace et n en ouvre aucun', function () {
    expect($this->admin->workspaceMemberships()->count())->toBe(0);
    ($this->as)('GET', 'workspaces')->assertOk()->assertJsonCount(0, 'workspaces');
    foreach (['', '/dashboard', '/trips', '/purchases', '/expenses', '/members', '/roles', '/activity', '/support-accesses'] as $path) {
        ($this->as)('GET', "workspaces/{$this->company->workspace->id}{$path}")->assertForbidden();
    }
    ($this->as)('POST', "workspaces/{$this->company->workspace->id}/suppliers", ['name' => 'X'])->assertForbidden();
});

test('personne ne se donne le role : ni par le profil, ni par l inscription, seulement depuis le serveur', function () {
    $owner = $this->company->members['owner'];
    $token = $owner->createToken('test')->plainTextToken;
    bearer($token, 'PUT', 'user', ['name' => 'X', 'is_super_admin' => true, 'two_factor_confirmed_at' => now()])->assertOk()->assertJsonPath('user.is_super_admin', false);
    bearer('', 'POST', 'auth/register', ['name' => 'Y', 'email' => 'y@example.test', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026', 'is_super_admin' => true])
        ->assertCreated()->assertJsonPath('user.is_super_admin', false);

    $this->artisan('platform:admin', ['action' => 'grant', 'email' => $owner->email])->assertSuccessful();
    expect($owner->refresh()->is_super_admin)->toBeTrue()->and($owner->tokens()->count())->toBe(0);
    $this->artisan('platform:admin', ['action' => 'revoke', 'email' => $owner->email])->assertSuccessful();
    expect($owner->refresh()->is_super_admin)->toBeFalse()
        ->and(PlatformLog::where('target_id', $owner->id)->pluck('event')->all())->toContain('admin_granted', 'admin_revoked');
    $this->artisan('platform:admin', ['action' => 'grant', 'email' => 'inconnu@example.test'])->assertFailed();
});

test('les journaux ne se modifient ni ne se suppriment, meme par la base', function () {
    supplier($this->company);
    PlatformLog::record(PlatformLog::SECURITY, 'essai');
    foreach (['platform_logs', 'audit_logs'] as $table) {
        $count = DB::table($table)->count();
        expect($count)->toBeGreaterThan(0);
        foreach ([fn () => DB::table($table)->update(['event' => 'faux']), fn () => DB::table($table)->delete(), fn () => DB::statement("truncate {$table} cascade")] as $attempt) {
            expect(fn () => DB::transaction($attempt))->toThrow(QueryException::class, 'ajout seul');
        }
        expect(DB::table($table)->count())->toBe($count)->and(DB::table($table)->where('event', 'faux')->exists())->toBeFalse();
    }
});

test('suspendre un compte coupe ses sessions, avec un motif, et le reactiver le rend', function () {
    $staff = $this->company->members['staff'];
    $session = $staff->createToken('telephone')->plainTextToken;
    ($this->as)('PUT', "admin/users/{$staff->id}/status", ['is_active' => false])->assertStatus(422)->assertJsonValidationErrors('reason');
    ($this->as)('PUT', "admin/users/{$staff->id}/status", ['is_active' => false, 'reason' => 'Compte partagé'])->assertOk()->assertJsonPath('data.is_active', false)->assertJsonPath('data.sessions', 0);
    bearer($session, 'GET', 'user')->assertUnauthorized();
    bearer('', 'POST', 'auth/login', ['email' => $staff->email, 'password' => 'password123'])->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_DEACTIVATED');

    ($this->as)('PUT', "admin/users/{$staff->id}/status", ['is_active' => true, 'reason' => 'Situation réglée'])->assertOk();
    bearer('', 'POST', 'auth/login', ['email' => $staff->email, 'password' => 'password123'])->assertOk();

    $log = PlatformLog::where('event', 'user_suspended')->sole();
    expect($log->user_id)->toBe($this->admin->id)->and($log->reason)->toBe('Compte partagé')->and($log->label)->toBe($staff->email);
});

test('aide a un compte bloque : confirmation, mot de passe et double authentification, sans jamais rien lire', function () {
    $user = User::factory()->unverified()->create(['email' => 'bloque@example.test']);
    ($this->as)('POST', "admin/users/{$user->id}/verification")->assertOk();
    Notification::assertSentTo($user, VerifyEmail::class);
    expect($user->refresh()->hasVerifiedEmail())->toBeFalse();
    ($this->as)('POST', "admin/users/{$user->id}/password-link")->assertOk();
    Notification::assertSentTo($user, ResetPassword::class);

    ($this->as)('DELETE', "admin/users/{$user->id}/two-factor", ['reason' => 'Téléphone perdu'])->assertStatus(400)->assertJsonPath('error.code', 'NOT_ENABLED');
    app(App\Services\TwoFactor::class)->prepare($user);
    $user->forceFill(['two_factor_confirmed_at' => now()])->save();
    ($this->as)('DELETE', "admin/users/{$user->id}/two-factor", ['reason' => 'Téléphone perdu'])->assertOk()->assertJsonPath('data.two_factor_enabled', false);

    $shown = ($this->as)('GET', "admin/users/{$user->id}")->assertOk()->getContent() . ($this->as)('GET', 'admin/users')->getContent();
    foreach (['password"', 'two_factor_secret', 'recovery', 'remember_token', $user->password] as $private) {
        expect($shown)->not->toContain($private);
    }
});

test('un SuperAdmin ne peut ecarter ni lui-meme ni un autre', function () {
    [$other] = superAdmin('autre-admin@example.test');
    foreach ([$this->admin, $other] as $target) {
        ($this->as)('PUT', "admin/users/{$target->id}/status", ['is_active' => false, 'reason' => 'x'])->assertStatus(400)->assertJsonPath('error.code', 'CANNOT_MODIFY_ADMIN');
        ($this->as)('DELETE', "admin/users/{$target->id}/two-factor", ['reason' => 'x'])->assertStatus(400);
        ($this->as)('DELETE', "admin/users/{$target->id}/sessions")->assertStatus(400);
    }
});

test('suspendre un espace bloque toute son equipe, sans rien supprimer, et seulement lui', function () {
    $other = Company::create();
    supplier($this->company);
    ($this->as)('PUT', "{$this->space}/status", ['status' => 'suspended', 'reason' => 'Impayé signalé'])->assertOk()->assertJsonPath('data.status', 'suspended');
    foreach (['owner', 'staff'] as $role) {
        $this->company->get('suppliers', $role)->assertForbidden()->assertJsonPath('error.code', 'WORKSPACE_SUSPENDED');
    }
    $other->get('suppliers')->assertOk();
    ($this->as)('PUT', "{$this->space}/status", ['status' => 'suspended', 'reason' => 'x'])->assertStatus(409);

    ($this->as)('PUT', "{$this->space}/status", ['status' => 'active', 'reason' => 'Réglé'])->assertOk()->assertJsonPath('data.status', 'active');
    $this->company->get('suppliers')->assertOk()->assertJsonCount(1, 'data');
    expect(PlatformLog::where('workspace_id', $this->company->workspace->id)->pluck('event')->all())->toEqualCanonicalizing(['workspace_suspended', 'workspace_reactivated']);
});

test('la fiche d un espace donne des nombres, jamais un nom de fournisseur ni un montant', function () {
    $this->company->post('suppliers', ['name' => 'Fournisseur Confidentiel'])->assertCreated();
    boxedProduct($this->company, ['name' => 'Produit Confidentiel']);
    $shown = ($this->as)('GET', $this->space)->assertOk()
        ->assertJsonPath('data.usage.products', ['used' => 1, 'maximum' => $this->plan->limits['max_products']])
        ->assertJsonPath('data.usage.users.used', 5)->assertJsonCount(5, 'data.members');
    expect($shown->getContent())->not->toContain('Confidentiel');

    ($this->as)('GET', 'admin/workspaces?search=' . urlencode($this->company->members['owner']->email))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.plan.slug', 'starter');
    ($this->as)('GET', 'admin/workspaces?status=suspended')->assertOk()->assertJsonCount(0, 'data');
});

test('le support ne lit un espace qu avec l accord du commercant, un motif, et pour 24 heures', function () {
    $this->company->post('suppliers', ['name' => 'Grossiste'])->assertCreated();
    ($this->as)('GET', "{$this->space}/support")->assertForbidden()->assertJsonPath('error.code', 'SUPPORT_NOT_APPROVED');
    ($this->as)('POST', "{$this->space}/support", ['reason' => 'court'])->assertStatus(422);
    ($this->as)('POST', "{$this->space}/support", ['reason' => 'Le coût affiché semble faux'])->assertCreated()->assertJsonPath('data.status', 'pending');
    Notification::assertSentTo($this->company->members['owner'], SupportAccessRequested::class, fn ($mail, $channels, $to) => str_contains((string) $mail->toMail($to)->render(), 'Le coût affiché semble faux'));
    ($this->as)('POST', "{$this->space}/support", ['reason' => 'Une deuxième demande'])->assertStatus(409);
    // Demander ne suffit pas
    ($this->as)('GET', "{$this->space}/support")->assertForbidden();

    $id = $this->company->get('support-accesses')->assertOk()->json('data.0.id');
    $this->company->put("support-accesses/{$id}", ['status' => 'approved'], 'manager')->assertForbidden();
    $stranger = Company::create();
    $stranger->put("support-accesses/{$id}", ['status' => 'approved'])->assertNotFound();
    $this->company->put("support-accesses/{$id}", ['status' => 'approved'])->assertOk()->assertJsonPath('data.0.status', 'approved');

    ($this->as)('GET', "{$this->space}/support")->assertOk()->assertJsonStructure(['data' => ['trips', 'purchases', 'expenses', 'activity', 'expires_at']])->assertJsonPath('data.activity.0.type', 'supplier');
    expect(PlatformLog::where('event', 'support_viewed')->sole()->reason)->toBe('Le coût affiché semble faux');
    // Lecture seule, et aucun autre espace
    ($this->as)('GET', "admin/workspaces/{$stranger->workspace->id}/support")->assertForbidden();
    ($this->as)('GET', "workspaces/{$this->company->workspace->id}/suppliers")->assertForbidden();

    $this->travel(25)->hours();
    $this->token = $this->admin->createToken('test', ['*', 'two-factor'])->plainTextToken;
    bearer($this->token, 'GET', "{$this->space}/support")->assertForbidden();
    $this->company->get('support-accesses')->assertJsonPath('data.0.status', 'closed');
});

test('le commercant refuse, ou arrete un acces accorde', function () {
    ($this->as)('POST', "{$this->space}/support", ['reason' => 'Vérifier une dépense'])->assertCreated();
    $id = SupportAccess::sole()->id;
    $this->company->put("support-accesses/{$id}", ['status' => 'refused'])->assertOk();
    $this->company->put("support-accesses/{$id}", ['status' => 'approved'])->assertStatus(409);
    ($this->as)('GET', "{$this->space}/support")->assertForbidden();

    ($this->as)('POST', "{$this->space}/support", ['reason' => 'Vérifier une dépense'])->assertCreated();
    $id = SupportAccess::where('status', 'pending')->sole()->id;
    $this->company->put("support-accesses/{$id}", ['status' => 'approved'])->assertOk();
    $this->company->put("support-accesses/{$id}", ['status' => 'closed'])->assertOk();
    ($this->as)('GET', "{$this->space}/support")->assertForbidden();
});

test('changer d offre fige le nouveau prix et change les limites, avec l historique', function () {
    $pro = Plan::where('slug', 'pro')->sole();
    $change = ['plan_id' => $pro->id, 'status' => 'active', 'billing_cycle' => 'yearly', 'ends_at' => now()->addYear()->toDateString(), 'reason' => 'Virement reçu'];
    ($this->as)('PUT', "admin/subscriptions/{$this->subscription->id}", [...$change, 'ends_at' => now()->subDay()->toDateString()])->assertStatus(422);
    ($this->as)('PUT', "admin/subscriptions/{$this->subscription->id}", $change)->assertOk()->assertJsonPath('data.amount', '19900.000000')->assertJsonPath('data.plan.slug', 'pro');
    expect($this->company->get('members')->json('seats.maximum'))->toBe(10);

    $log = PlatformLog::where('event', 'subscription_updated')->sole();
    expect($log->details['before']['plan'])->toBe('starter')->and($log->details['after']['plan'])->toBe('pro')->and($log->reason)->toBe('Virement reçu');

    // Une hausse de prix ne touche pas un abonnement en cours
    $plan = ($this->as)('GET', 'admin/plans')->json('data.2');
    ($this->as)('PUT', "admin/plans/{$pro->id}", [...collect($plan)->except(['id', 'slug', 'currency', 'subscribers'])->all(), 'price_monthly' => '2500', 'price_yearly' => '25000', 'reason' => 'Nouveaux tarifs'])->assertOk()->assertJsonPath('data.price_yearly', '25000.000000');
    expect($this->subscription->refresh()->amount)->toBe('19900.000000');
});

test('prolonger un essai termine rouvre l espace', function () {
    $this->company->workspace->update(['status' => 'trial', 'trial_ends_at' => now()->subDay()]);
    $this->subscription->update(['status' => 'trial', 'ends_at' => now()->subDay(), 'trial_ends_at' => now()->subDay()]);
    $this->company->post('suppliers', ['name' => 'X'])->assertForbidden()->assertJsonPath('error.code', 'TRIAL_EXPIRED');
    ($this->as)('PUT', "admin/subscriptions/{$this->subscription->id}", ['plan_id' => $this->plan->id, 'status' => 'trial', 'billing_cycle' => 'monthly', 'ends_at' => now()->addWeek()->toDateString(), 'reason' => 'Une semaine de plus'])
        ->assertOk()->assertJsonPath('data.amount', '0.000000');
    $this->company->post('suppliers', ['name' => 'X'])->assertCreated();
});

test('une offre garde ses limites connues et celles qu elle a sont controlees aussitot', function () {
    $plan = collect(($this->as)('GET', 'admin/plans')->assertOk()->assertJsonCount(4, 'data')->json('data'))->firstWhere('slug', 'starter');
    $payload = [...collect($plan)->except(['id', 'slug', 'currency', 'subscribers'])->all(), 'price_monthly' => '990', 'price_yearly' => bcadd($plan['price_yearly'], '0', 2), 'reason' => 'Essai'];
    ($this->as)('PUT', "admin/plans/{$plan['id']}", [...$payload, 'limits' => [...$plan['limits'], 'inventee' => 3]])->assertStatus(422);
    ($this->as)('PUT', "admin/plans/{$plan['id']}", [...$payload, 'is_active' => false])->assertStatus(422)->assertJsonValidationErrors('is_active');
    ($this->as)('PUT', "admin/plans/{$plan['id']}", [...$payload, 'limits' => [...$plan['limits'], 'max_products' => 0]])->assertOk();
    $this->company->post('products', ['name' => 'X', 'base_unit_id' => unit('pcs')])->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
    expect(array_keys(PlatformLog::where('event', 'plan_updated')->sole()->details['after']))->toBe(['limits']);
});

test('une annonce parait dans la langue du commercant entre ses deux dates', function () {
    $text = ['level' => 'warning', 'title' => ['fr' => 'Maintenance', 'ar' => 'صيانة'], 'body' => ['fr' => 'Dimanche à 2 h', 'ar' => null], 'starts_at' => now()->subHour()->toISOString(), 'ends_at' => now()->addDay()->toISOString()];
    ($this->as)('POST', 'admin/announcements', [...$text, 'title' => ['ar' => 'x']])->assertStatus(422);
    ($this->as)('POST', 'admin/announcements', $text)->assertCreated()->assertJsonPath('data.state', 'current');
    ($this->as)('POST', 'admin/announcements', [...$text, 'starts_at' => now()->addHour()->toISOString()])->assertCreated()->assertJsonPath('data.state', 'scheduled');

    $token = $this->company->members['staff']->createToken('test')->plainTextToken;
    $this->withHeader('Accept-Language', 'ar');
    $this->company->members['staff']->update(['locale' => 'ar']);
    bearer($token, 'GET', 'announcements')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'صيانة')->assertJsonPath('data.0.body', 'Dimanche à 2 h');
    ($this->as)('DELETE', 'admin/announcements/' . Announcement::current()->sole()->id)->assertNoContent();
    bearer($token, 'GET', 'announcements')->assertJsonCount(0, 'data');
});

test('fermer les inscriptions n empeche ni les invitations ni la connexion', function () {
    $closed = ['registrations_open' => false, 'support_email' => 'aide@example.test', 'support_phone' => null];
    ($this->as)('PUT', 'admin/settings', $closed)->assertOk()->assertJsonPath('data.registrations_open', false);
    bearer('', 'GET', 'platform')->assertOk()->assertExactJson(['data' => [...$closed, 'features' => App\Support\Features::all()]]);
    $account = ['name' => 'Nadia', 'email' => 'nadia@example.test', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026'];
    bearer('', 'POST', 'auth/register', $account)->assertForbidden()->assertJsonPath('error.code', 'REGISTRATION_CLOSED');

    $this->company->delete('members/' . $this->company->workspace->members()->where('user_id', $this->company->members['staff']->id)->value('id'))->assertOk();
    $this->subscription->update(['plan_id' => Plan::where('slug', 'pro')->sole()->id]);
    $role = App\Models\Role::where('name', 'staff')->whereNull('workspace_id')->sole()->id;
    $this->company->post('invitations', ['email' => 'nadia@example.test', 'role_id' => $role])->assertCreated();
    bearer('', 'POST', 'auth/register', [...$account, 'invitation_token' => App\Models\WorkspaceInvitation::sole()->token])->assertCreated();
});

test('chiffres, etat des services, journal et pannes', function () {
    bearer('', 'POST', 'auth/login', ['email' => $this->company->members['staff']->email, 'password' => 'faux'])->assertUnauthorized();
    Route::get('api/v1/panne', fn () => throw new RuntimeException('client Confidentiel'));
    bearer('', 'GET', 'panne')->assertStatus(500);
    bearer('', 'GET', 'panne')->assertStatus(500);

    $overview = ($this->as)('GET', 'admin/overview')->assertOk()->assertJsonCount(12, 'data.growth')->assertJsonPath('data.alerts.failed_logins', 1)->assertJsonPath('data.alerts.errors', 1);
    expect($overview->json('data.users.total'))->toBe(User::count())->and($overview->json('data.growth.11.users'))->toBe(User::count())
        ->and($overview->json('data.workspaces.by_status.active'))->toBe(0)
        ->and($overview->json('data.workspaces.by_status.trial'))->toBe(1)
        ->and($overview->json('data.subscriptions.expected_monthly'))->toBe(bcadd($this->subscription->amount, '0', 2));

    $this->withHeader('Accept-Language', 'ar');
    expect(($this->as)('GET', 'admin/overview')->json('data.growth'))->toBe($overview->json('data.growth'));
    $this->withHeader('Accept-Language', 'fr');

    $system = ($this->as)('GET', 'admin/system')->assertOk()->assertJsonPath('data.services.database.ok', true)->assertJsonPath('data.migrations.pending', 0);
    expect($system->getContent())->not->toContain('Confidentiel')->and($system->json('data.errors.0.details.class'))->toBe('RuntimeException');
    foreach (['DB_PASSWORD', 'APP_KEY', config('app.key'), config('database.connections.pgsql.password')] as $secret) {
        expect($system->getContent())->not->toContain((string) $secret);
    }

    ($this->as)('GET', 'admin/logs?category=security&event=login_failed')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.details.email', $this->company->members['staff']->email);
    ($this->as)('GET', 'admin/logs?search=' . urlencode($this->company->members['staff']->email))->assertOk()->assertJsonCount(1, 'data');
    ($this->as)('GET', 'admin/logs?to=' . now()->subDays(2)->toDateString())->assertOk()->assertJsonCount(0, 'data');
});

it('garde a chaque mise en ligne les tarifs, limites et reglages decides dans l\'administration', function () {
    $plan = Plan::where('slug', 'pro')->firstOrFail();
    $plan->update(['price_monthly' => '2490', 'name' => 'Pro 2027', 'is_active' => false, 'limits' => [...$plan->limits, 'max_products' => 7000]]);
    SystemSetting::store(['support_phone' => '0550 00 00 00', 'registrations_open' => false]);
    // Une limite apparue dans une nouvelle version : absente ici, elle doit etre ajoutee
    $limits = $plan->refresh()->limits;
    $added = $limits['max_storage_mb'];
    unset($limits['max_storage_mb']);
    $plan->update(['limits' => $limits]);

    $this->seed();

    $plan->refresh();
    expect($plan->price_monthly)->toBe('2490.000000')
        ->and($plan->name)->toBe('Pro 2027')
        ->and($plan->is_active)->toBeFalse()
        ->and($plan->limits['max_products'])->toBe(7000)
        ->and($plan->limits['max_storage_mb'])->toBe($added)
        ->and(SystemSetting::current())->toMatchArray(['support_phone' => '0550 00 00 00', 'registrations_open' => false]);
});
