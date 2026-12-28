<?php

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use App\Models\Permission;

uses()->group('tenant-isolation');

/**
 * Tenant Isolation Tests
 * 
 * These tests verify that data from one workspace is completely isolated from another.
 * We create two workspaces with different users and attempt various cross-access scenarios.
 * 
 * Note: Only Phase 3 routes (Auth, Workspaces, Tenant Isolation) are tested.
 * Business module routes (trips, suppliers, products, etc.) are commented out
 * and will be tested in later phases.
 */

beforeEach(function () {
    // Ensure roles, currencies, units, and expense categories are seeded
    $this->artisan('db:seed', ['--class' => 'RoleSeeder']);
    $this->artisan('db:seed', ['--class' => 'CurrencySeeder']);
    $this->artisan('db:seed', ['--class' => 'UnitSeeder']);
    $this->artisan('db:seed', ['--class' => 'ExpenseCategorySeeder']);
    
    // Create Role instances
    $this->ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->firstOrFail();
    $this->adminRole = Role::where('name', 'admin')->whereNull('workspace_id')->firstOrFail();
    $this->managerRole = Role::where('name', 'manager')->whereNull('workspace_id')->firstOrFail();
    $this->staffRole = Role::where('name', 'staff')->whereNull('workspace_id')->firstOrFail();
    $this->accountantRole = Role::where('name', 'accountant')->whereNull('workspace_id')->firstOrFail();

    // Create Workspace A with User A (owner)
    $this->userA = User::factory()->create([
        'email' => 'usera@workspaceA.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $this->workspaceA = Workspace::factory()->create([
        'name' => 'Workspace A',
        'slug' => 'workspace-a-' . Str::random(6),
        'owner_id' => $this->userA->id,
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->userA->id,
        'workspace_id' => $this->workspaceA->id,
        'role_id' => $this->ownerRole->id,
        'status' => 'active',
    ]);

    // Tout espace reel a un abonnement ; sans lui, l'offre gratuite n'admet que le proprietaire
    \App\Models\Subscription::factory()->create([
        'workspace_id' => $this->workspaceA->id,
        'plan_id' => \App\Models\Plan::where('slug', 'pro')->sole()->id,
    ]);

    // Create Workspace B with User B (owner)
    $this->userB = User::factory()->create([
        'email' => 'userb@workspaceB.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $this->workspaceB = Workspace::factory()->create([
        'name' => 'Workspace B',
        'slug' => 'workspace-b-' . Str::random(6),
        'owner_id' => $this->userB->id,
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->userB->id,
        'workspace_id' => $this->workspaceB->id,
        'role_id' => $this->ownerRole->id,
        'status' => 'active',
    ]);

    // Create User C as member of Workspace A (staff role)
    $this->userC = User::factory()->create([
        'email' => 'userc@workspaceA.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->userC->id,
        'workspace_id' => $this->workspaceA->id,
        'role_id' => $this->staffRole->id,
        'status' => 'active',
    ]);

    // Create User D as member of Workspace B (manager role)
    $this->userD = User::factory()->create([
        'email' => 'userd@workspaceB.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->userD->id,
        'workspace_id' => $this->workspaceB->id,
        'role_id' => $this->managerRole->id,
        'status' => 'active',
    ]);
});

/**
 * Test 1: Direct API requests using another workspace UUID
 * Testing workspace-level routes that exist in Phase 3
 */
test('User A cannot access Workspace B workspace details via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceB->id}");

    $response->assertStatus(403);
});

test('User A cannot update Workspace B via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->putJson("/api/v1/workspaces/{$this->workspaceB->id}", [
            'name' => 'Hacked Workspace',
        ]);

    $response->assertStatus(403);
});

test('User A cannot delete Workspace B via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->deleteJson("/api/v1/workspaces/{$this->workspaceB->id}");

    $response->assertStatus(403);
});

test('User A cannot access Workspace B members via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceB->id}/members");

    $response->assertStatus(403);
});

test('User A cannot create member in Workspace B via direct UUID', function () {
    $newUser = User::factory()->create(['email' => 'newmember@test.com']);
    
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson("/api/v1/workspaces/{$this->workspaceB->id}/members", [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403);
});

test('User A cannot access Workspace B roles via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceB->id}/roles");

    $response->assertStatus(403);
});

test('User A cannot create role in Workspace B via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson("/api/v1/workspaces/{$this->workspaceB->id}/roles", [
            'name' => 'hacker_role',
            'description' => 'Malicious role',
        ]);

    $response->assertStatus(403);
});

test('User A cannot access Workspace B permissions via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceB->id}/permissions");

    $response->assertStatus(403);
});

test('User A cannot switch to Workspace B via direct UUID', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson("/api/v1/workspaces/{$this->workspaceB->id}/switch");

    $response->assertStatus(403);
});

/**
 * Test 2: Manipulating workspace_id in request payloads
 * Testing that workspace_id from payload is ignored in favor of URL parameter
 */
test('User A cannot create member in Workspace B by passing workspace_id', function () {
    $newUser = User::factory()->create(['email' => 'payloadtest@test.com']);
    
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson('/api/v1/workspaces/' . $this->workspaceA->id . '/members', [
            'user_id' => $newUser->id,
            'role_id' => $this->staffRole->id,
            'workspace_id' => $this->workspaceB->id, // Attempt to inject
        ]);

    // Should create in Workspace A (from URL), not Workspace B
    $response->assertStatus(201);
    $createdMember = WorkspaceMember::where('user_id', $newUser->id)->first();
    expect($createdMember)->not->toBeNull();
    expect($createdMember->workspace_id)->toBe($this->workspaceA->id);
});

test('User A cannot create invitation in Workspace B by passing workspace_id', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson('/api/v1/workspaces/' . $this->workspaceA->id . '/invitations', [
            'email' => 'malicious@test.com',
            'role_id' => $this->staffRole->id,
            'workspace_id' => $this->workspaceB->id,
        ]);

    // Should create in Workspace A (from URL), not Workspace B
    $response->assertStatus(201);
    $createdInvitation = \App\Models\WorkspaceInvitation::where('email', 'malicious@test.com')->first();
    expect($createdInvitation)->not->toBeNull();
    expect($createdInvitation->workspace_id)->toBe($this->workspaceA->id);
});

test('User A cannot create role in Workspace B by passing workspace_id', function () {
    $response = $this->actingAs($this->userA, 'sanctum')
        ->postJson('/api/v1/workspaces/' . $this->workspaceA->id . '/roles', [
            'name' => 'malicious_role',
            'description' => 'Malicious role',
            'workspace_id' => $this->workspaceB->id,
        ]);

    // Should create in Workspace A (from URL), not Workspace B
    $response->assertStatus(201);
    $createdRole = Role::where('name', 'malicious_role')->first();
    expect($createdRole)->not->toBeNull();
    expect($createdRole->workspace_id)->toBe($this->workspaceA->id);
});

/**
 * Test 3: Accessing another workspace's resources by ID
 * Testing that resource IDs from another workspace cannot be accessed
 */
test('User A cannot view Workspace B member by ID', function () {
    $memberB = WorkspaceMember::where('workspace_id', $this->workspaceB->id)
        ->where('user_id', $this->userB->id)
        ->first();

    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceA->id}/members/{$memberB->id}");

    $response->assertStatus(404);
});

test('User A cannot update Workspace B member by ID', function () {
    $memberB = WorkspaceMember::where('workspace_id', $this->workspaceB->id)
        ->where('user_id', $this->userB->id)
        ->first();

    $response = $this->actingAs($this->userA, 'sanctum')
        ->putJson("/api/v1/workspaces/{$this->workspaceA->id}/members/{$memberB->id}", [
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(404);
});

test('User A cannot delete Workspace B member by ID', function () {
    $memberB = WorkspaceMember::where('workspace_id', $this->workspaceB->id)
        ->where('user_id', $this->userB->id)
        ->first();

    $response = $this->actingAs($this->userA, 'sanctum')
        ->deleteJson("/api/v1/workspaces/{$this->workspaceA->id}/members/{$memberB->id}");

    $response->assertStatus(404);
});

test('User A cannot view Workspace B invitation by ID', function () {
    $invitationB = \App\Models\WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspaceB->id,
        'email' => 'inviteB@test.com',
        'role_id' => $this->staffRole->id,
    ]);

    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceA->id}/invitations/{$invitationB->id}");

    $response->assertStatus(404);
});

test('User A cannot cancel Workspace B invitation by ID', function () {
    $invitationB = \App\Models\WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspaceB->id,
        'email' => 'cancelB@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($this->userA, 'sanctum')
        ->deleteJson("/api/v1/workspaces/{$this->workspaceA->id}/invitations/{$invitationB->id}");

    $response->assertStatus(404);
});

test('User A cannot view Workspace B role by ID', function () {
    $roleB = Role::factory()->create([
        'workspace_id' => $this->workspaceB->id,
        'name' => 'workspace_b_role',
    ]);

    $response = $this->actingAs($this->userA, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceA->id}/roles/{$roleB->id}");

    $response->assertStatus(404);
});

test('User A cannot update Workspace B role by ID', function () {
    $roleB = Role::factory()->create([
        'workspace_id' => $this->workspaceB->id,
        'name' => 'workspace_b_role_update',
    ]);

    $response = $this->actingAs($this->userA, 'sanctum')
        ->putJson("/api/v1/workspaces/{$this->workspaceA->id}/roles/{$roleB->id}", [
            'name' => 'hacked_role',
        ]);

    $response->assertStatus(404);
});

test('User A cannot delete Workspace B role by ID', function () {
    $roleB = Role::factory()->create([
        'workspace_id' => $this->workspaceB->id,
        'name' => 'workspace_b_role_delete',
    ]);

    $response = $this->actingAs($this->userA, 'sanctum')
        ->deleteJson("/api/v1/workspaces/{$this->workspaceA->id}/roles/{$roleB->id}");

    $response->assertStatus(404);
});

/**
 * Test 4: Member of workspace can access, non-member cannot
 */
test('User C (member of Workspace A) can access Workspace A data', function () {
    $response = $this->actingAs($this->userC, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceA->id}/members");

    $response->assertStatus(200);
});

test('User D (member of Workspace B) cannot access Workspace A data', function () {
    $response = $this->actingAs($this->userD, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceA->id}/members");

    $response->assertStatus(403);
});

test('User C cannot access Workspace B data', function () {
    $response = $this->actingAs($this->userC, 'sanctum')
        ->getJson("/api/v1/workspaces/{$this->workspaceB->id}/members");

    $response->assertStatus(403);
});

/**
 * Test 5: Global scope cannot be bypassed
 */
test('Global scope applies to all query types', function () {
    app()->instance('current_workspace_id', $this->workspaceA->id);

    // Test all query builder methods
    expect(Workspace::all()->count())->toBe(1); // Only workspaceA for userA
    expect(Workspace::get()->count())->toBe(1);
    expect(Workspace::first())->not->toBeNull();
    expect(Workspace::find($this->workspaceA->id))->not->toBeNull();
    expect(Workspace::find($this->workspaceB->id))->toBeNull(); // Should not find workspaceB

    // Count
    expect(Workspace::count())->toBe(1);

    // With relations
    $workspace = Workspace::with('members')->find($this->workspaceA->id);
    expect($workspace->members->count())->toBe(2); // owner + userC
});

test('Global scope applies to soft deleted models', function () {
    // Soft delete workspaceA
    $this->workspaceA->delete();

    // Should not appear in normal queries
    expect(Workspace::count())->toBe(1); // Only workspaceB

    // But should appear with withTrashed
    expect(Workspace::withTrashed()->count())->toBe(2);

    // Restore
    $this->workspaceA->restore();
    expect(Workspace::count())->toBe(2);
});

test('Global scope respects workspace context from middleware', function () {
    // Simulate middleware setting workspace context
    app()->instance('current_workspace_id', $this->workspaceB->id);

    // Now queries should scope to Workspace B
    expect(Workspace::count())->toBe(1);
    expect(Workspace::first()->id)->toBe($this->workspaceB->id);

    // Clean up
    app()->forgetInstance('current_workspace_id');
});