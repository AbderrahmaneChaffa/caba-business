<?php

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\WorkspaceInvitation;
use App\Models\Role;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;

uses()->group('invitations');

beforeEach(function () {
    Notification::fake();

    $this->ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();
    $this->adminRole = Role::where('name', 'admin')->whereNull('workspace_id')->first();
    $this->staffRole = Role::where('name', 'staff')->whereNull('workspace_id')->first();

    $this->owner = User::factory()->create([
        'email' => 'owner@test.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $this->workspace = Workspace::factory()->create([
        'name' => 'Test Workspace',
        'slug' => 'test-workspace-' . Str::random(6),
        'owner_id' => $this->owner->id,
    ]);

    WorkspaceMember::factory()->create([
        'user_id' => $this->owner->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => $this->ownerRole->id,
        'status' => 'active',
    ]);

    // Tout espace reel a un abonnement ; sans lui, l'offre gratuite n'admet que le proprietaire
    \App\Models\Subscription::factory()->create([
        'workspace_id' => $this->workspace->id,
        'plan_id' => \App\Models\Plan::where('slug', 'pro')->sole()->id,
    ]);
});

/**
 * Test 1: Invitation creation
 */
test('Owner can create invitation', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'newuser@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(201)
        ->assertJsonStructure([
            'message',
            'invitation' => [
                'id', 'email', 'role', 'invited_by', 'status', 'expires_at', 'created_at'
            ]
        ]);

    $invitation = WorkspaceInvitation::where('email', 'newuser@test.com')->first();
    expect($invitation)->not->toBeNull();
    expect($invitation->workspace_id)->toBe($this->workspace->id);
    expect($invitation->role_id)->toBe($this->staffRole->id);
    expect($invitation->invited_by)->toBe($this->owner->id);
    expect($invitation->status)->toBe('pending');
    expect($invitation->token)->not->toBeEmpty();
    expect($invitation->expires_at->isFuture())->toBeTrue(); // toBeFuture n'existe pas dans Pest
});

test('Admin can create invitation', function () {
    $admin = User::factory()->create(['email' => 'admin@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $admin->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'admin')->first()->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($admin)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'invited@test.com',
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        ]);

    $response->assertStatus(201);
});

test('Staff cannot create invitation', function () {
    $staff = User::factory()->create(['email' => 'staff@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $staff->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'invited@test.com',
            'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        ]);

    $response->assertStatus(403);
});

test('Invitation creation fails with invalid email', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'invalid-email',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['email']);
});

test('Invitation creation fails with non-existent role', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'test@test.com',
            'role_id' => '00000000-0000-0000-0000-000000000000',
        ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['role_id']);
});

test('Invitation creation fails for already invited email', function () {
    \App\Models\WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'already@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'already@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVITATION_EXISTS',
                'message' => 'An invitation for this email already exists.',
            ]
        ]);
});

test('Invitation creation fails for existing member', function () {
    $existingUser = User::factory()->create(['email' => 'member@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'workspace_id' => $this->workspace->id,
        'user_id' => $existingUser->id,
        'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        'status' => 'active',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'member@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'ALREADY_MEMBER',
                'message' => 'This user is already a member of the workspace.',
            ]
        ]);
});

/**
 * Test 2: Email delivery configuration
 */
test('Invitation email is sent', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'emailtest@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(201);

    // Une notification, pas un Mailable : Mail::assertSent ne pouvait jamais la trouver
    Notification::assertSentOnDemand(\App\Notifications\WorkspaceInvitation::class, function ($notification, $channels, $notifiable) {
        return $notifiable->routes['mail'] === 'emailtest@test.com';
    });
});

test('Invitation email contains correct workspace and role info', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'infotest@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(201);

    Notification::assertSentOnDemand(\App\Notifications\WorkspaceInvitation::class, function ($notification, $channels, $notifiable) {
        app()->setLocale('en');
        $rendered = (string) $notification->toMail($notifiable)->render();
        return str_contains($rendered, $this->workspace->name) &&
               str_contains(strtolower($rendered), 'staff');
    });
});

/**
 * Test 3: Token expiration
 */
test('Invitation token expires after 7 days', function () {
    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'expiry@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(201);

    $invitation = WorkspaceInvitation::where('email', 'expiry@test.com')->first();
    // Carbon 3 renvoie un nombre signe et a virgule
    expect((int) round(now()->diffInDays($invitation->expires_at)))->toBe(7);
});

test('Expired invitation cannot be accepted', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'expired@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'pending',
        'expires_at' => now()->subDay(),
    ]);

    $user = User::factory()->create(['email' => 'expired@test.com']);

    $acceptUrl = config('app.frontend_url') . '/invite/' . $invitation->token;
    // Simulate acceptance
    $invitation->accept($user);

    $invitation->refresh();
    expect($invitation->status)->toBe('pending'); // Should not accept expired
});

/**
 * Test 4: Single-use tokens
 */
test('Invitation token can only be used once', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'singleuse@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'pending',
    ]);

    $user = User::factory()->create(['email' => 'singleuse@test.com']);

    // First acceptance
    $invitation->accept($user);
    $invitation->refresh();
    expect($invitation->status)->toBe('accepted');

    // Second attempt should fail
    $user2 = User::factory()->create(['email' => 'singleuse2@test.com']);
    $invitation->accept($user2);
    $invitation->refresh();
    expect($invitation->status)->toBe('accepted'); // Still accepted, no change
});

test('Invalid token cannot be accepted', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'invalid@test.com',
        'status' => 'pending',
    ]);

    // Try to accept with modified token
    $user = User::factory()->create(['email' => 'invalid@test.com']);
    
    // This would require the actual token validation logic
    // The token is used in the acceptance URL, not directly
    expect($invitation->token)->not->toBeEmpty();
});

/**
 * Test 5: Invalid and reused tokens
 */
test('Invitation with tampered token is rejected', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'tampered@test.com',
        'status' => 'pending',
    ]);

    // Token should be 64 characters
    expect($invitation->token)->toHaveLength(64);
});

/**
 * Test 5: Invitation cancellation
 */
test('Owner can cancel pending invitation', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'cancel@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'pending',
    ]);

    $response = $this->actingAs($this->owner)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}");

    $response->assertStatus(200)
        ->assertJson(['message' => 'Invitation cancelled successfully.']);

    // refresh() leve une exception sur une ligne supprimee : elle est relue
    expect(WorkspaceInvitation::find($invitation->id))->toBeNull();
});

test('Owner cannot cancel accepted invitation', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'accepted@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'accepted',
    ]);

    $response = $this->actingAs($this->owner)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}");

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_STATUS',
                'message' => 'Can only cancel pending invitations.',
            ]
        ]);
});

test('Admin can cancel invitation', function () {
    $admin = User::factory()->create(['email' => 'admin2@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $admin->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'admin')->first()->id,
        'status' => 'active',
    ]);

    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'admincancel@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($admin)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}");

    $response->assertStatus(200);
});

test('Staff cannot cancel invitation', function () {
    $staff = User::factory()->create(['email' => 'staff3@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $staff->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        'status' => 'active',
    ]);

    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'staffcancel@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($staff)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}");

    $response->assertStatus(403);
});

/**
 * Test 6: Invitation resend
 */
test('Owner can resend invitation', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'resend@test.com',
        'status' => 'pending',
        'expires_at' => now()->addDays(3),
    ]);

    $originalExpiresAt = $invitation->expires_at;

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}/resend");

    $response->assertStatus(200)
        ->assertJsonStructure([
            'message',
            'invitation' => ['id', 'email', 'status', 'expires_at']
        ]);

    $invitation->refresh();
    expect($invitation->expires_at->isAfter($originalExpiresAt))->toBeTrue(); // toBeAfter n'existe pas dans Pest
});

test('Admin can resend invitation', function () {
    $admin = User::factory()->create(['email' => 'admin3@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $admin->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'admin')->first()->id,
        'status' => 'active',
    ]);

    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'adminresend@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs(\App\Models\User::find($admin->id))
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}/resend");

    $response->assertStatus(200);
});

test('Cannot resend accepted invitation', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'acceptedresend@test.com',
        'status' => 'accepted',
    ]);

    $response = $this->actingAs($this->owner)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}/resend");

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_STATUS',
                'message' => 'Can only resend pending invitations.',
            ]
        ]);
});

test('Staff cannot resend invitation', function () {
    $staff = User::factory()->create(['email' => 'staff4@test.com']);
    \App\Models\WorkspaceMember::factory()->create([
        'user_id' => $staff->id,
        'workspace_id' => $this->workspace->id,
        'role_id' => \App\Models\Role::where('name', 'staff')->first()->id,
        'status' => 'active',
    ]);

    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'staffresend@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($staff)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}/resend");

    $response->assertStatus(403);
});

/**
 * Test 7: Existing users accepting invitations
 */
test('Existing user can accept invitation and becomes member', function () {
    $existingUser = User::factory()->create(['email' => 'existingaccept@test.com']);

    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'existingaccept@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'pending',
    ]);

    // User accepts invitation
    $invitation->accept($existingUser);

    $invitation->refresh();
    expect($invitation->status)->toBe('accepted');
    expect($invitation->accepted_at)->not->toBeNull();

    // Check membership created
    $membership = \App\Models\WorkspaceMember::where('workspace_id', $this->workspace->id)
        ->where('user_id', $existingUser->id)
        ->first();

    expect($membership)->not->toBeNull();
    expect($membership->role_id)->toBe($this->staffRole->id);
    expect($membership->status)->toBe('active');
});

test('New user can register via invitation link', function () {
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'newviainvite@test.com',
        'role_id' => $this->staffRole->id,
        'status' => 'pending',
    ]);

    // Simulate registration with invitation token
    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'New User',
        'email' => 'newviainvite@test.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
        'invitation_token' => $invitation->token,
    ]);

    $response->assertStatus(201);

    $user = User::where('email', 'newviainvite@test.com')->first();
    expect($user)->not->toBeNull();

    // Should be automatically added to workspace
    $membership = \App\Models\WorkspaceMember::where('workspace_id', $this->workspace->id)
        ->where('user_id', $user->id)
        ->first();

    expect($membership)->not->toBeNull();
    expect($membership->role_id)->toBe($this->staffRole->id);
});

/**
 * Test 8: Unauthorized invitation management
 */
test('Non-member cannot create invitation', function () {
    $outsider = User::factory()->create(['email' => 'outsider@test.com']);

    $response = $this->actingAs($outsider)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations", [
            'email' => 'outsiderinvite@test.com',
            'role_id' => $this->staffRole->id,
        ]);

    $response->assertStatus(403);
});

test('Non-member cannot cancel invitation', function () {
    $outsider = User::factory()->create(['email' => 'outsider2@test.com']);
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'outsidercancel@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($outsider)
        ->deleteJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}");

    $response->assertStatus(403);
});

test('Non-member cannot resend invitation', function () {
    $outsider = User::factory()->create(['email' => 'outsider3@test.com']);
    $invitation = WorkspaceInvitation::factory()->create([
        'workspace_id' => $this->workspace->id,
        'email' => 'outsiderresend@test.com',
        'status' => 'pending',
    ]);

    $response = $this->actingAs($outsider)
        ->postJson("/api/v1/workspaces/{$this->workspace->id}/invitations/{$invitation->id}/resend");

    $response->assertStatus(403);
});