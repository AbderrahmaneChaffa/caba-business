<?php

use App\Models\Role;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Notifications\ResetPassword;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

uses()->group('auth');

beforeEach(function () {
    $this->user = User::factory()->create(['email' => 'user@example.com', 'password' => Hash::make('motdepasse123')]);
    $this->login = fn (array $extra = []) => $this->postJson('/api/v1/auth/login', ['email' => 'user@example.com', 'password' => 'motdepasse123', ...$extra]);
});

test('protected routes refuse requests without a token', function (string $method, string $url) {
    $this->json($method, $url)->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
})->with([
    ['GET', '/api/v1/user'],
    ['PUT', '/api/v1/user'],
    ['GET', '/api/v1/workspaces'],
    ['POST', '/api/v1/workspaces'],
    ['POST', '/api/v1/auth/logout'],
]);

test('the current user is returned with a token', function () {
    $token = ($this->login)()->assertOk()['token'];

    $this->withToken($token)->getJson('/api/v1/user')
        ->assertOk()
        ->assertJsonPath('user.email', 'user@example.com')
        ->assertJsonMissingPath('user.password');
});

test('a token no longer works after logout', function () {
    $token = ($this->login)()->assertOk()['token'];

    $this->withToken($token)->postJson('/api/v1/auth/logout')->assertOk();

    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/user')->assertUnauthorized();
});

test('a session is short unless remember is requested', function () {
    ($this->login)()->assertOk();
    ($this->login)(['remember' => true])->assertOk();

    [$short, $long] = $this->user->tokens()->orderBy('id')->get();

    expect((int) round(now()->diffInHours($short->expires_at)))->toBe(12)->and($long->expires_at)->toBeNull();
});

test('login ignores the case of the email address', function () {
    $this->postJson('/api/v1/auth/login', ['email' => 'USER@example.com', 'password' => 'motdepasse123'])->assertOk();
});

test('deactivating an account closes its open sessions', function () {
    $token = ($this->login)()->assertOk()['token'];
    $this->user->update(['is_active' => false]);
    app('auth')->forgetGuards();

    $this->withToken($token)->getJson('/api/v1/user')->assertForbidden()->assertJsonPath('error.code', 'ACCOUNT_DEACTIVATED');
});

test('profile and password can be updated inside a workspace context', function () {
    $workspace = Workspace::factory()->create(['owner_id' => $this->user->id]);
    WorkspaceMember::factory()->create([
        'user_id' => $this->user->id,
        'workspace_id' => $workspace->id,
        'role_id' => Role::where('name', 'owner')->whereNull('workspace_id')->sole()->id,
    ]);
    $token = ($this->login)()->assertOk()['token'];

    $this->withToken($token)->withHeader('X-Workspace-ID', $workspace->id)->getJson('/api/v1/user')
        ->assertOk()->assertJsonPath('user.current_workspace.id', $workspace->id);
    $this->withToken($token)->putJson('/api/v1/user', ['name' => 'Nouveau Nom', 'locale' => 'ar'])
        ->assertOk()->assertJsonPath('user.name', 'Nouveau Nom');
    $this->withToken($token)->putJson('/api/v1/user/password', [
        'current_password' => 'motdepasse123', 'password' => 'nouveau12345', 'password_confirmation' => 'nouveau12345',
    ])->assertOk();

    expect(Hash::check('nouveau12345', $this->user->fresh()->password))->toBeTrue();
});

test('login attempts are limited without blocking normal navigation', function () {
    $token = ($this->login)()->assertOk()['token'];

    foreach (range(1, 10) as $ignored) {
        $this->withToken($token)->getJson('/api/v1/user')->assertOk();
    }
    foreach (range(1, 4) as $ignored) {
        $this->postJson('/api/v1/auth/login', ['email' => 'user@example.com', 'password' => 'faux'])->assertUnauthorized();
    }

    ($this->login)()->assertTooManyRequests()->assertJsonPath('error.code', 'RATE_LIMITED')->assertHeader('Retry-After');
    $this->withToken($token)->getJson('/api/v1/user')->assertOk();
});

test('people behind one shared address do not block each other, a password tried on many accounts is stopped', function () {
    $wrong = fn (string $email) => $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => 'faux']);
    foreach (range(1, 5) as $ignored) {
        $wrong('voisin@example.com')->assertUnauthorized();
    }
    $wrong('voisin@example.com')->assertTooManyRequests();
    // Meme compte, ecrit autrement
    $wrong('  VOISIN@example.com ')->assertTooManyRequests();
    ($this->login)()->assertOk();

    foreach (range(1, 14) as $i) {
        $wrong("compte{$i}@example.com")->assertUnauthorized();
    }
    ($this->login)()->assertTooManyRequests();
});

test('a forged address does not give more login attempts', function () {
    $attempt = fn (int $i) => $this->withHeader('X-Forwarded-For', "203.0.113.{$i}")
        ->postJson('/api/v1/auth/login', ['email' => 'user@example.com', 'password' => 'faux']);

    foreach (range(1, 5) as $i) {
        $attempt($i)->assertUnauthorized();
    }
    $attempt(6)->assertTooManyRequests();

    // Un serveur declare devant l'application transmet, lui, la vraie adresse
    config(['trustedproxy.proxies' => '127.0.0.1']);
    $attempt(7)->assertUnauthorized();
});

test('announcements and public settings have their own request budget', function () {
    $token = ($this->login)()->assertOk()['token'];
    $remaining = fn () => (int) $this->withToken($token)->getJson('/api/v1/user')->assertOk()->headers->get('X-RateLimit-Remaining');
    $before = $remaining();
    foreach (range(1, 5) as $ignored) {
        $this->withToken($token)->getJson('/api/v1/platform')->assertOk();
        $this->withToken($token)->getJson('/api/v1/announcements')->assertOk();
    }
    expect($remaining())->toBe($before - 1);
});

test('the password reset link points to the application and closes open sessions', function () {
    Notification::fake();
    $token = ($this->login)()->assertOk()['token'];

    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'user@example.com'])->assertOk();

    Notification::assertSentTo($this->user, ResetPassword::class, function (ResetPassword $notification) {
        $url = $notification->toMail($this->user)->actionUrl;

        return str_starts_with($url, "http://app.test/reset-password/{$notification->token}?email=user%40example.com");
    });

    $this->postJson('/api/v1/auth/reset-password', [
        'token' => Password::createToken($this->user), 'email' => 'user@example.com',
        'password' => 'nouveau12345', 'password_confirmation' => 'nouveau12345',
    ])->assertOk();

    app('auth')->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/user')->assertUnauthorized();
});

test('unknown api routes answer in json', function () {
    $this->getJson('/api/v1/inconnu')->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
});
