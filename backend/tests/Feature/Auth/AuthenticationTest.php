<?php

use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\Event;

uses()->group('auth');

test('registration creates user with workspace and sends verification email', function () {
    Event::fake([Registered::class, PasswordReset::class]);
    
    $payload = [
        'name' => 'Test User',
        'email' => 'test@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
        'locale' => 'fr',
        'timezone' => 'Africa/Algiers',
    ];

    $response = $this->postJson('/api/v1/auth/register', $payload);

    $response->assertStatus(201)
        ->assertJsonStructure([
            'message',
            'user' => ['id', 'name', 'email', 'locale', 'timezone', 'current_workspace'],
            'workspace' => ['id', 'name', 'slug', 'status'],
            'token',
            'token_type',
        ]);

    $user = User::where('email', 'test@example.com')->first();
    expect($user)->not->toBeNull();
    expect($user->name)->toBe('Test User');
    expect($user->locale)->toBe('fr');
    expect($user->timezone)->toBe('Africa/Algiers');
    expect($user->email_verified_at)->toBeNull();
    expect(Hash::check('password123', $user->password))->toBeTrue();

    // Verify workspace was created
    $workspace = Workspace::where('owner_id', $user->id)->first();
    expect($workspace)->not->toBeNull();
    expect($workspace->status)->toBe('trial');
    expect($workspace->trial_ends_at)->not->toBeNull();

    // Verify workspace member with owner role
    $membership = WorkspaceMember::where('user_id', $user->id)->first();
    expect($membership)->not->toBeNull();
    expect($membership->status)->toBe('active');
    expect($membership->role->name)->toBe('owner');

    // Verify event was dispatched
    Event::assertDispatched(Registered::class);
});

test('registration fails with invalid email', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'Test',
        'email' => 'invalid-email',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['email']);
});

test('registration fails with weak password', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'Test',
        'email' => 'test@example.com',
        'password' => '123',
        'password_confirmation' => '123',
    ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['password']);
});

test('registration fails when passwords do not match', function () {
    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'Test',
        'email' => 'test@example.com',
        'password' => 'password123',
        'password_confirmation' => 'different',
    ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['password']);
});

test('registration fails with duplicate email', function () {
    User::factory()->create(['email' => 'existing@example.com']);

    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'Test',
        'email' => 'existing@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ]);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['email']);
});

test('login with valid credentials returns token and workspaces', function () {
    $user = User::factory()->create([
        'email' => 'login@test.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
    ]);

    $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
    $ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();
    WorkspaceMember::factory()->create([
        'user_id' => $user->id,
        'workspace_id' => $workspace->id,
        'role_id' => $ownerRole->id,
        'status' => 'active',
    ]);

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => 'login@test.com',
        'password' => 'password123',
    ]);

    $response->assertStatus(200)
        ->assertJsonStructure([
            'message',
            'user',
            'workspaces',
            'selected_workspace',
            'token',
            'token_type',
        ]);

    expect($response['token'])->not->toBeEmpty();
    expect($response['token_type'])->toBe('Bearer');
    expect($response['user']['email'])->toBe('login@test.com');
    expect($response['workspaces'])->toHaveCount(1);
});

test('login fails with invalid credentials', function () {
    $user = User::factory()->create([
        'email' => 'login@test.com',
        'password' => Hash::make('password123'),
    ]);

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => 'login@test.com',
        'password' => 'wrongpassword',
    ]);

    $response->assertStatus(401)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'The provided credentials are incorrect.',
            ]
        ]);
});

test('login fails for deactivated user', function () {
    $user = User::factory()->create([
        'email' => 'login@test.com',
        'password' => Hash::make('password123'),
        'is_active' => false,
    ]);

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => 'login@test.com',
        'password' => 'password123',
    ]);

    $response->assertStatus(403)
        ->assertJson([
            'error' => [
                'code' => 'ACCOUNT_DEACTIVATED',
                'message' => 'Your account has been deactivated. Please contact support.',
            ]
        ]);
});

test('login returns 2FA requirement when enabled', function () {
    $user = User::factory()->create([
        'email' => '2fa@test.com',
        'password' => Hash::make('password123'),
        'email_verified_at' => now(),
        'two_factor_secret' => encrypt('testsecret'),
        'two_factor_confirmed_at' => now(),
    ]);

    $response = $this->postJson('/api/v1/auth/login', [
        'email' => '2fa@test.com',
        'password' => 'password123',
    ]);

    $response->assertStatus(200)
        ->assertJson([
            'message' => 'Two-factor authentication required.',
            'requires_two_factor' => true,
        ]);
});

test('logout revokes current token', function () {
    $user = User::factory()->create();
    $token = $user->createToken('test')->plainTextToken;
    $tokenId = $user->tokens()->latest()->first()->id;

    $response = $this->withHeaders(['Authorization' => "Bearer {$token}"])
        ->postJson('/api/v1/auth/logout');

    $response->assertStatus(200)
        ->assertJson(['message' => 'Logged out successfully.']);

    // Token should be revoked
    $user->refresh();
    expect($user->tokens()->where('id', $tokenId)->first())->toBeNull();
});

test('forgot password sends reset email', function () {
    $user = User::factory()->create(['email' => 'reset@test.com']);

    $response = $this->postJson('/api/v1/auth/forgot-password', [
        'email' => 'reset@test.com',
    ]);

    $response->assertStatus(200)
        ->assertJson([
            'message' => 'If the email exists, a password reset link has been sent.',
        ]);

    // Should not reveal if email exists
    $response = $this->postJson('/api/v1/auth/forgot-password', [
        'email' => 'nonexistent@test.com',
    ]);
    $response->assertStatus(200);
});

test('password reset works with valid token', function () {
    $user = User::factory()->create(['email' => 'reset@test.com']);

    // Create a valid reset token
    $token = Password::createToken($user);

    $response = $this->postJson('/api/v1/auth/reset-password', [
        'token' => $token,
        'email' => 'reset@test.com',
        'password' => 'newpassword123',
        'password_confirmation' => 'newpassword123',
    ]);

    $response->assertStatus(200)
        ->assertJson(['message' => 'Password has been reset successfully.']);

    $user->refresh();
    expect(Hash::check('newpassword123', $user->password))->toBeTrue();
});

test('password reset fails with invalid token', function () {
    $response = $this->postJson('/api/v1/auth/reset-password', [
        'token' => 'invalid-token',
        'email' => 'test@test.com',
        'password' => 'newpassword123',
        'password_confirmation' => 'newpassword123',
    ]);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_TOKEN',
                'message' => 'The provided token is invalid or has expired.',
            ]
        ]);
});

test('email verification works with valid signature', function () {
    $user = User::factory()->create(['email_verified_at' => null]);

    $url = URL::temporarySignedRoute(
        'auth.verify-email',
        now()->addMinutes(60),
        ['id' => $user->id, 'hash' => sha1($user->getEmailForVerification())]
    );

    $response = $this->get($url);

    $response->assertStatus(200)
        ->assertJson(['message' => 'Email verified successfully.']);

    $user->refresh();
    expect($user->email_verified_at)->not->toBeNull();
});

test('email verification fails with expired signature', function () {
    $user = User::factory()->create(['email_verified_at' => null]);

    $url = URL::temporarySignedRoute(
        'auth.verify-email',
        now()->subMinutes(61),
        ['id' => $user->id, 'hash' => sha1($user->getEmailForVerification())]
    );

    $response = $this->get($url);

    $response->assertStatus(403);
});

test('resend verification email works', function () {
    $user = User::factory()->create(['email_verified_at' => null]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/auth/resend-verification');

    $response->assertStatus(200)
        ->assertJson(['message' => 'Verification email sent.']);
});

test('already verified email returns appropriate message', function () {
    $user = User::factory()->create(['email_verified_at' => now()]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/auth/resend-verification');

    $response->assertStatus(200)
        ->assertJson(['message' => 'Email already verified.']);
});