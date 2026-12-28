<?php

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Services\WorkspaceProvisioner;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses()->group('workspace', 'tenant-isolation');

beforeEach(function () {
    $this->provision = fn (User $user, string $name) => app(WorkspaceProvisioner::class)->create($user, ['name' => $name]);
    $this->role = fn (string $name) => Role::where('name', $name)->whereNull('workspace_id')->sole();
    $this->join = fn (Workspace $workspace, string $role) => tap(User::factory()->create(), fn (User $user) => WorkspaceMember::factory()->create([
        'workspace_id' => $workspace->id, 'user_id' => $user->id, 'role_id' => ($this->role)($role)->id,
    ]));

    $this->alice = User::factory()->create();
    $this->bob = User::factory()->create();
    $this->a = ($this->provision)($this->alice, 'Alpha');
    $this->b = ($this->provision)($this->bob, 'Beta');
});

test('a user creates and lists only their own workspaces', function () {
    $this->actingAs($this->alice, 'sanctum')->postJson('/api/v1/workspaces', ['name' => 'Alpha Deux', 'default_locale' => 'ar'])
        ->assertCreated()
        ->assertJsonPath('workspace.status', 'trial');

    $names = $this->getJson('/api/v1/workspaces')->assertOk()->json('workspaces.*.name');

    expect($names)->toEqualCanonicalizing(['Alpha', 'Alpha Deux']);
});

test('no workspace route answers a non member', function (string $method, string $path) {
    $member = $this->b->members()->sole();
    $path = strtr($path, ['{member}' => $member->id, '{role}' => ($this->role)('staff')->id]);

    $this->actingAs($this->alice, 'sanctum')
        ->json($method, "/api/v1/workspaces/{$this->b->id}{$path}")
        ->assertForbidden()
        ->assertJsonPath('error.code', 'ACCESS_DENIED');
})->with([
    ['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/switch'], ['GET', '/dashboard'],
    ['GET', '/members'], ['POST', '/members'], ['GET', '/members/{member}'], ['PUT', '/members/{member}'], ['DELETE', '/members/{member}'],
    ['POST', '/invitations'],
    ['GET', '/roles'], ['POST', '/roles'], ['GET', '/roles/{role}'], ['PUT', '/roles/{role}'], ['DELETE', '/roles/{role}'],
    ['GET', '/permissions'],
]);

test('the workspace header can neither override the url nor open another workspace', function () {
    $this->actingAs($this->alice, 'sanctum');

    $this->withHeader('X-Workspace-ID', $this->a->id)->getJson("/api/v1/workspaces/{$this->b->id}/members")
        ->assertBadRequest()->assertJsonPath('error.code', 'WORKSPACE_MISMATCH');
    $this->withHeader('X-Workspace-ID', $this->b->id)->getJson('/api/v1/user')->assertForbidden();
    $this->withHeader('X-Workspace-ID', 'pas-un-uuid')->getJson('/api/v1/user')->assertNotFound();
});

test('a former member loses access', function () {
    $member = ($this->join)($this->a, 'staff');
    $this->actingAs($member, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")->assertOk();

    WorkspaceMember::where('user_id', $member->id)->update(['status' => 'inactive']);

    $this->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")->assertForbidden();
});

test('a suspended workspace is closed with an explicit code', function () {
    $this->a->update(['status' => 'suspended']);

    $this->actingAs($this->alice, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")
        ->assertForbidden()->assertJsonPath('error.code', 'WORKSPACE_SUSPENDED');
});

// Depuis la phase 12, un essai fini garde ses donnees en lecture (docs/REGLES_METIER.md, « Abonnement »)
test('an expired trial can be read but refuses writing with an explicit code', function () {
    $this->a->update(['trial_ends_at' => '2020-01-01']);

    $this->actingAs($this->alice, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")->assertOk();
    $this->postJson("/api/v1/workspaces/{$this->a->id}/suppliers", ['name' => 'X'])
        ->assertForbidden()->assertJsonPath('error.code', 'TRIAL_EXPIRED');
});

test('workspace details include the trial subscription', function () {
    $this->actingAs($this->alice, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}")
        ->assertOk()
        ->assertJsonPath('workspace.subscription.status', 'trial')
        ->assertJsonPath('workspace.subscription.plan.slug', 'starter')
        ->assertJsonPath('current_user_role', 'owner');
});

test('a new dashboard is empty and lists only recorded events', function () {
    $response = $this->actingAs($this->alice, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")
        ->assertOk()
        ->assertJsonPath('overview.revenue.count', 0)
        ->assertJsonPath('overview.purchases.count', 0)
        ->assertJsonPath('overview.expenses.count', 0)
        ->assertJsonPath('overview.margin', null)
        ->assertJsonPath('subscription.status', 'trial');

    expect($response->json('recent_activity.*.type'))->toEqualCanonicalizing(['workspace_created', 'member_joined', 'trial_started']);
});

test('dashboard totals exclude other workspaces and drafts', function () {
    $currency = DB::table('currencies')->where('code', 'DZD')->value('id');
    $sale = fn (Workspace $w, User $u, string $status, int $amount) => DB::table('sales')->insert([
        'id' => (string) Str::uuid(), 'workspace_id' => $w->id, 'code' => Str::random(8), 'status' => $status,
        'sale_date' => now(), 'currency_id' => $currency, 'total_amount_dzd' => $amount, 'created_by' => $u->id,
    ]);
    $sale($this->a, $this->alice, 'confirmed', 1000);
    $sale($this->a, $this->alice, 'draft', 50);
    $sale($this->b, $this->bob, 'confirmed', 9999);

    $this->actingAs($this->alice, 'sanctum')->getJson("/api/v1/workspaces/{$this->a->id}/dashboard")
        ->assertOk()
        ->assertJsonPath('overview.revenue', ['count' => 1, 'total' => '1000.000000']);
});

test('an admin cannot grant more rights than their own', function () {
    $admin = ($this->join)($this->a, 'admin');
    $staff = ($this->join)($this->a, 'staff');
    $membership = WorkspaceMember::where('user_id', $staff->id)->sole();
    $base = "/api/v1/workspaces/{$this->a->id}";
    $owner = ($this->role)('owner')->id;
    $this->actingAs($admin, 'sanctum');

    $this->putJson("{$base}/members/{$membership->id}", ['role_id' => $owner])->assertForbidden();
    $this->postJson("{$base}/members", ['user_id' => User::factory()->create()->id, 'role_id' => $owner])->assertForbidden();
    $this->postJson("{$base}/invitations", ['email' => 'x@example.com', 'role_id' => $owner])->assertForbidden();
    $this->postJson("{$base}/roles", ['name' => 'super', 'level' => 100])->assertForbidden();
    $this->postJson("{$base}/roles", ['name' => 'facturation', 'permissions' => [Permission::where('name', 'manage_subscription')->sole()->id]])->assertForbidden();
    $this->putJson("{$base}/members/{$membership->id}", ['role_id' => ($this->role)('manager')->id])->assertOk();
});

test('two workspaces can use the same custom role name', function () {
    foreach ([[$this->alice, $this->a], [$this->bob, $this->b]] as [$user, $workspace]) {
        $this->actingAs($user, 'sanctum')->postJson("/api/v1/workspaces/{$workspace->id}/roles", ['name' => 'vendeur'])->assertCreated();
    }
});

test('published plans are public', function () {
    $this->getJson('/api/v1/plans')
        ->assertOk()
        ->assertJsonPath('plans.*.slug', ['free', 'starter', 'pro', 'business'])
        ->assertJsonPath('plans.1.price_monthly', 990);
});

test('reference seeders can run again without changing role ids', function () {
    $before = Role::orderBy('name')->pluck('id', 'name')->all();

    $this->seed();
    $this->seed();

    expect(Role::orderBy('name')->pluck('id', 'name')->all())->toBe($before);
});
