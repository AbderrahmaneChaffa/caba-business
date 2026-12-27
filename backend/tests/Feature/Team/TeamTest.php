<?php

use App\Models\AuditLog;
use App\Models\Permission;
use App\Models\Plan;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\User;
use App\Models\WorkspaceInvitation;
use App\Models\WorkspaceMember;
use App\Notifications\WorkspaceInvitation as InvitationMail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    Notification::fake();
    $this->company = Company::create('admin', 'staff');
    subscribe($this->company, 'pro');
});

function subscribe(Company $company, string $plan): void
{
    Subscription::where('workspace_id', $company->workspace->id)->delete();
    Subscription::factory()->create(['workspace_id' => $company->workspace->id, 'plan_id' => Plan::where('slug', $plan)->sole()->id]);
}

function roleId(string $name): string
{
    return Role::where('name', $name)->whereNull('workspace_id')->sole()->id;
}

function memberId(Company $company, string $role): string
{
    return WorkspaceMember::where('workspace_id', $company->workspace->id)->where('user_id', $company->members[$role]->id)->value('id');
}

function invite(Company $company, string $email, string $role = 'manager', string $as = 'owner'): TestResponse
{
    return $company->post('invitations', ['email' => $email, 'role_id' => roleId($role)], $as);
}

function linkOf(string $email): string
{
    return WorkspaceInvitation::where('email', $email)->latest('created_at')->first()->token;
}

/** Appel hors espace, comme la personne invitee. */
function callAs(string $method, string $path, ?User $as = null, array $data = []): TestResponse
{
    app()->forgetInstance('current_workspace_id');
    app('auth')->forgetGuards();
    $test = $as ? test()->actingAs($as->fresh()) : test();

    return $test->json($method, "/api/v1/{$path}", $data);
}

test('une personne sans compte rejoint l espace par son e-mail, avec son role et rien d autre', function () {
    invite($this->company, 'Nadia@Example.test', 'manager')->assertCreated()
        ->assertJsonPath('invitation.email', 'nadia@example.test')->assertJsonMissing(['token' => linkOf('nadia@example.test')]);
    Notification::assertSentOnDemand(InvitationMail::class, fn ($mail, $channels, $to) => $to->routes['mail'] === 'nadia@example.test'
        && str_ends_with($mail->toMail($to)->actionUrl, '/invite/' . linkOf('nadia@example.test')));

    $token = linkOf('nadia@example.test');
    callAs('GET', "invitations/{$token}")->assertOk()
        ->assertJsonPath('data.workspace', $this->company->workspace->name)->assertJsonPath('data.role', 'manager')->assertJsonPath('data.has_account', false);

    $account = ['name' => 'Nadia', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026', 'invitation_token' => $token];
    // Le lien ne vaut que pour l'adresse invitee
    callAs('POST', 'auth/register', data: [...$account, 'email' => 'autre@example.test'])->assertForbidden()->assertJsonPath('error.code', 'INVITATION_OTHER_EMAIL');
    expect(User::where('email', 'autre@example.test')->exists())->toBeFalse();

    callAs('POST', 'auth/register', data: [...$account, 'email' => 'nadia@example.test'])->assertCreated();
    $nadia = User::where('email', 'nadia@example.test')->sole();
    $spaces = callAs('GET', 'workspaces', $nadia)->assertOk()->json('workspaces');

    expect($nadia->hasVerifiedEmail())->toBeTrue()
        ->and($spaces)->toHaveCount(1)
        ->and($spaces[0])->id->toBe($this->company->workspace->id)->role->toBe('manager')->is_owner->toBeFalse();

    $this->company->members['manager'] = $nadia;
    $this->company->get('purchases', 'manager')->assertOk();
    $this->company->get('activity', 'manager')->assertForbidden();
    invite($this->company, 'x@example.test', 'staff', 'manager')->assertForbidden();
});

test('une personne qui a deja un compte accepte avec lui, et avec lui seulement', function () {
    $karim = User::factory()->create(['email' => 'karim@example.test', 'email_verified_at' => null]);
    invite($this->company, 'karim@example.test')->assertCreated();
    $token = linkOf('karim@example.test');
    callAs('GET', "invitations/{$token}")->assertJsonPath('data.has_account', true);

    callAs('POST', "invitations/{$token}/accept")->assertUnauthorized();
    callAs('POST', "invitations/{$token}/accept", User::factory()->create())->assertForbidden()->assertJsonPath('error.code', 'INVITATION_OTHER_EMAIL');
    callAs('POST', "invitations/{$token}/accept", $karim)->assertOk()->assertJsonPath('data.workspace_id', $this->company->workspace->id);

    // Une seule fois
    callAs('POST', "invitations/{$token}/accept", $karim)->assertGone();
    callAs('GET', "invitations/{$token}")->assertGone();
    expect($karim->fresh()->hasVerifiedEmail())->toBeTrue()
        ->and(WorkspaceMember::where('user_id', $karim->id)->count())->toBe(1);
});

test('un lien expire, annule ou remplace ne fonctionne plus', function () {
    $user = User::factory()->create(['email' => 'a@example.test']);
    $id = invite($this->company, 'a@example.test')->json('invitation.id');
    $first = linkOf('a@example.test');

    $this->company->post("invitations/{$id}/resend", [])->assertOk();
    $second = linkOf('a@example.test');
    callAs('POST', "invitations/{$first}/accept", $user)->assertGone();

    WorkspaceInvitation::whereKey($id)->update(['expires_at' => now()->subMinute()]);
    callAs('POST', "invitations/{$second}/accept", $user)->assertGone();
    $this->company->get('invitations')->assertJsonPath('invitations.0.is_expired', true);

    // Expiree, l'invitation peut etre refaite
    $id = invite($this->company, 'a@example.test')->assertCreated()->json('invitation.id');
    $third = linkOf('a@example.test');
    $this->company->delete("invitations/{$id}")->assertOk();
    callAs('POST', "invitations/{$third}/accept", $user)->assertGone();
    expect(WorkspaceMember::where('user_id', $user->id)->exists())->toBeFalse();
});

test('l offre limite les membres actifs et les invitations en attente ensemble', function () {
    subscribe($this->company, 'starter'); // 3 personnes : l'equipe est deja complete
    $this->company->get('members')->assertJsonPath('seats', ['used' => 3, 'maximum' => 3]);
    invite($this->company, 'b@example.test')->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');

    // Une place se libere, puis l'invitation l'occupe
    $staff = memberId($this->company, 'staff');
    $this->company->put("members/{$staff}", ['status' => 'inactive'])->assertOk();
    $karim = User::factory()->create(['email' => 'karim@example.test']);
    invite($this->company, 'karim@example.test')->assertCreated();
    invite($this->company, 'c@example.test')->assertForbidden();
    $this->company->put("members/{$staff}", ['status' => 'active'])->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');

    // Accepter n'a pas besoin d'une place de plus, sauf si l'offre a baisse entre-temps
    subscribe($this->company, 'free');
    callAs('POST', 'invitations/' . linkOf('karim@example.test') . '/accept', $karim)->assertForbidden()->assertJsonPath('error.code', 'QUOTA_EXCEEDED');
    subscribe($this->company, 'starter');
    callAs('POST', 'invitations/' . linkOf('karim@example.test') . '/accept', $karim)->assertOk();
});

test('suspendre ou retirer un membre lui ferme l espace aussitot', function () {
    $staff = memberId($this->company, 'staff');
    $this->company->get('trips', 'staff')->assertOk();
    $this->company->put("members/{$staff}", ['status' => 'inactive'])->assertOk();
    $this->company->get('trips', 'staff')->assertForbidden();
    // Suspendu : visible de ceux qui peuvent le retablir seulement
    expect(array_column($this->company->get('members')->json('members'), 'status'))->toContain('inactive');

    $this->company->put("members/{$staff}", ['status' => 'active'])->assertOk();
    $this->company->get('trips', 'staff')->assertOk();
    $this->company->delete("members/{$staff}")->assertOk();
    $this->company->get('trips', 'staff')->assertForbidden();
    expect($this->company->members['staff']->fresh())->not->toBeNull();
});

test('personne ne s accorde de droits ni ne touche au proprietaire', function () {
    $owner = memberId($this->company, 'owner');
    $admin = memberId($this->company, 'admin');

    // Soi-meme : ni plus, ni moins
    $this->company->put("members/{$admin}", ['role_id' => roleId('owner')], 'admin')->assertStatus(400)->assertJsonPath('error.code', 'CANNOT_MODIFY_SELF');
    $this->company->put("members/{$admin}", ['role_id' => roleId('staff')], 'admin')->assertStatus(400);
    $this->company->put('members/' . memberId($this->company, 'staff'), ['role_id' => roleId('admin')], 'staff')->assertForbidden();

    $this->company->put("members/{$owner}", ['status' => 'inactive'], 'admin')->assertForbidden();
    $this->company->delete("members/{$owner}", 'admin')->assertForbidden();
    $this->company->put("members/{$owner}", ['role_id' => roleId('staff')])->assertStatus(400)->assertJsonPath('error.code', 'CANNOT_MODIFY_OWNER');
    // Un seul proprietaire : son role ne se donne pas
    invite($this->company, 'd@example.test', 'owner')->assertForbidden();
    $this->company->put("members/{$admin}", ['role_id' => roleId('owner')])->assertForbidden();

    expect(WorkspaceMember::where('workspace_id', $this->company->workspace->id)->where('role_id', roleId('owner'))->count())->toBe(1);
});

test('un role propre a l espace donne exactement ses permissions', function () {
    $ids = Permission::whereIn('name', ['view_trips', 'view_expenses', 'view_users', 'manage_users'])->pluck('id', 'name');
    $role = $this->company->post('roles', ['name' => 'Assistante', 'level' => 45, 'permissions' => $ids->values()->all()])->assertCreated()->json('role.id');
    $this->company->put('members/' . memberId($this->company, 'staff'), ['role_id' => $role])->assertOk();

    $this->company->get('expenses', 'staff')->assertOk();
    $this->company->get('purchases', 'staff')->assertForbidden();
    // Gerer l'equipe ne permet pas de donner un role plus riche que le sien
    invite($this->company, 'e@example.test', 'staff', 'staff')->assertForbidden();
    $this->company->post('invitations', ['email' => 'e@example.test', 'role_id' => $role], 'staff')->assertCreated();

    // Une permission retiree cesse de valoir a la requete suivante
    $this->company->put("roles/{$role}", ['permissions' => $ids->except('view_expenses')->values()->all()])->assertOk();
    $this->company->get('expenses', 'staff')->assertForbidden();
    $this->company->delete("roles/{$role}")->assertStatus(400)->assertJsonPath('error.code', 'ROLE_IN_USE');
});

test('la liste des roles dit lesquels la personne peut donner', function () {
    $assignable = fn (string $as) => collect($this->company->get('roles', $as)->assertOk()->json('roles'))->where('can_assign', true)->pluck('name')->sort()->values()->all();

    expect($assignable('owner'))->toBe(['accountant', 'admin', 'manager', 'staff'])
        ->and($assignable('admin'))->toBe(['accountant', 'admin', 'manager', 'staff']);
    $this->company->get('roles', 'staff')->assertForbidden();
    $this->company->post('roles', ['name' => 'owner'])->assertUnprocessable();
});

test('le journal retrace les actions de l equipe, sans lien d invitation', function () {
    $supplier = supplier($this->company, 'Yiwu Trading');
    $this->company->put("suppliers/{$supplier}", ['name' => 'Yiwu Trading Co'], 'admin')->assertOk();
    $this->company->delete("suppliers/{$supplier}")->assertSuccessful();
    invite($this->company, 'f@example.test')->assertCreated();
    $this->company->put('members/' . memberId($this->company, 'staff'), ['role_id' => roleId('manager')], 'admin')->assertOk();
    $this->company->put('', ['name' => 'Nouveau nom'])->assertOk();

    $log = $this->company->get('activity')->assertOk()->json('data');
    expect(array_map(fn ($row) => "{$row['type']} {$row['event']}", array_slice($log, 0, 6)))->toBe([
        'workspace updated', 'member updated', 'invitation created', 'supplier deleted', 'supplier updated', 'supplier created',
    ])
        ->and($log[3]['label'])->toBe('SUP-0001')
        ->and($log[2]['label'])->toBe('f@example.test')
        ->and($log[1])->label->toBe($this->company->members['staff']->name)->user->name->toBe($this->company->members['admin']->name)
        ->and(AuditLog::withoutGlobalScopes()->get()->toJson())->not->toContain(linkOf('f@example.test'));

    $admin = $this->company->members['admin']->id;
    expect($this->company->get("activity?user_id={$admin}")->json('meta.total'))->toBe(2);
    $this->company->get('activity', 'staff')->assertForbidden();
    expect(array_column(Company::create()->get('activity')->json('data'), 'type'))->not->toContain('supplier');
});

test('les parametres de l espace se modifient avec la permission, et seulement elle', function () {
    $this->company->put('', ['name' => 'Atelier', 'default_locale' => 'ar', 'timezone' => 'Europe/Paris'], 'admin')->assertOk();
    $this->company->put('', ['name' => 'Pirate'], 'staff')->assertForbidden();
    $this->company->put('', ['timezone' => 'Mars/Base'])->assertUnprocessable();
    // Tous les totaux sont en dinars
    $this->company->put('', ['default_currency' => 'EUR'])->assertUnprocessable();
    expect($this->company->workspace->fresh())->name->toBe('Atelier')->default_locale->toBe('ar')->timezone->toBe('Europe/Paris');
});

test('l equipe d une autre entreprise reste hors d atteinte', function () {
    $other = Company::create('staff');
    subscribe($other, 'pro');
    $invitation = invite($other, 'g@example.test')->json('invitation.id');
    $member = memberId($other, 'staff');

    foreach ([['GET', "members/{$member}"], ['PUT', "members/{$member}"], ['DELETE', "members/{$member}"],
        ['GET', "invitations/{$invitation}"], ['DELETE', "invitations/{$invitation}"], ['POST', "invitations/{$invitation}/resend"]] as [$method, $path]) {
        $this->company->call($method, $path, ['status' => 'inactive'])->assertNotFound();
    }
    $foreign = $other->post('roles', ['name' => 'Prive'])->json('role.id');
    $this->company->post('invitations', ['email' => 'h@example.test', 'role_id' => $foreign])->assertStatus(400)->assertJsonPath('error.code', 'INVALID_ROLE');
    $this->company->put("roles/{$foreign}", ['name' => 'Vole'])->assertNotFound();
    expect(WorkspaceMember::find($member)->status)->toBe('active');
});

test('la base refuse deux invitations en attente pour la meme adresse', function () {
    invite($this->company, 'i@example.test')->assertCreated();
    invite($this->company, 'I@example.test')->assertStatus(400)->assertJsonPath('error.code', 'INVITATION_EXISTS');
    $row = (array) DB::table('workspace_invitations')->first();
    expect(fn () => DB::transaction(fn () => DB::table('workspace_invitations')->insert([...$row, 'id' => fake()->uuid(), 'token' => 'x'])))
        ->toThrow(Illuminate\Database\QueryException::class);
});
