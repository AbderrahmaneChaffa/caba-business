<?php

use App\Models\Plan;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;

uses()->group('auth');

function registrationPayload(array $overrides = []): array
{
    return [
        'name' => 'Amine Benali',
        'workspace_name' => 'Benali Import',
        'email' => 'amine@example.com',
        'password' => 'motdepasse123',
        'password_confirmation' => 'motdepasse123',
        'locale' => 'fr',
        'timezone' => 'Africa/Algiers',
        ...$overrides,
    ];
}

test('registration creates an owner, a trial workspace and a trial subscription', function () {
    Notification::fake();

    $response = $this->postJson('/api/v1/auth/register', registrationPayload())
        ->assertCreated()
        ->assertJsonPath('user.is_active', true)
        ->assertJsonPath('user.email_verified_at', null)
        ->assertJsonPath('workspace.name', 'Benali Import')
        ->assertJsonPath('verification_email_queued', true);

    $user = User::where('email', 'amine@example.com')->sole();
    $workspace = Workspace::findOrFail($response['workspace']['id']);
    $membership = $workspace->members()->sole();
    $subscription = $workspace->subscriptions()->sole();

    expect($workspace->owner_id)->toBe($user->id)
        ->and($workspace->access())->toBe('full')
        ->and($membership->user_id)->toBe($user->id)
        ->and($membership->role->name)->toBe('owner')
        ->and($membership->role->hasPermissionTo('manage_users'))->toBeTrue()
        ->and($subscription->status)->toBe('trial')
        ->and($subscription->plan->slug)->toBe('starter')
        ->and((int) round(now()->diffInDays($subscription->trial_ends_at)))->toBe(14);
});

test('exactly one verification email is sent on registration', function () {
    Notification::fake();

    $this->postJson('/api/v1/auth/register', registrationPayload())->assertCreated();

    Notification::assertSentTimes(VerifyEmail::class, 1);
});

test('the verification email survives the queue and its link verifies the account', function () {
    // Sans Notification::fake : la notification est serialisee, executee et rendue pour de vrai
    $token = $this->postJson('/api/v1/auth/register', registrationPayload())->assertCreated()['token'];

    $message = app('mailer')->getSymfonyTransport()->messages()->sole()->getOriginalMessage();
    expect($message->getSubject())->toBe('Confirmez votre adresse e-mail');

    preg_match('~http://app\.test/verify-email\?[^"\s<]+~', $message->getHtmlBody(), $match);
    parse_str(parse_url(html_entity_decode($match[0]), PHP_URL_QUERY), $query);
    expect($query)->toHaveKeys(['id', 'hash', 'expires', 'signature']);

    $id = $query['id'];
    unset($query['id']);

    // La page React appelle l'API depuis une autre adresse que celle connue du worker
    $this->getJson("http://localhost:5173/api/v1/auth/verify-email/{$id}?" . http_build_query($query))
        ->assertOk()
        ->assertJson(['message' => 'Email verified successfully.']);

    $this->withToken($token)->getJson('/api/v1/workspaces')->assertOk()->assertJsonCount(1, 'workspaces');
});

test('a tampered verification link is refused', function () {
    $user = User::factory()->unverified()->create();
    $url = (new VerifyEmail)->verificationUrl($user);
    parse_str(parse_url($url, PHP_URL_QUERY), $query);
    unset($query['id']);
    $query['expires'] += 3600;

    $this->getJson("/api/v1/auth/verify-email/{$user->id}?" . http_build_query($query))->assertForbidden();

    expect($user->fresh()->hasVerifiedEmail())->toBeFalse();
});

test('an unverified account can sign in and resend the email but cannot reach a workspace', function () {
    $token = $this->postJson('/api/v1/auth/register', registrationPayload())->assertCreated()['token'];
    $workspace = Workspace::sole();

    $this->postJson('/api/v1/auth/login', ['email' => 'amine@example.com', 'password' => 'motdepasse123'])
        ->assertOk()
        ->assertJsonPath('user.email_verified_at', null);

    $this->withToken($token)->getJson('/api/v1/user')->assertOk();
    $this->withToken($token)->postJson('/api/v1/auth/resend-verification')->assertOk();

    foreach (['/api/v1/workspaces', "/api/v1/workspaces/{$workspace->id}", "/api/v1/workspaces/{$workspace->id}/dashboard"] as $url) {
        $this->withToken($token)->getJson($url)->assertForbidden()->assertJsonPath('error.code', 'EMAIL_NOT_VERIFIED');
    }
});

test('resending the verification email requires authentication', function () {
    $this->postJson('/api/v1/auth/resend-verification')->assertUnauthorized();
});

test('email addresses are unique regardless of case', function () {
    User::factory()->create(['email' => 'amine@example.com']);

    $this->postJson('/api/v1/auth/register', registrationPayload(['email' => 'Amine@Example.com']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

test('validation messages follow the requested language', function (string $language, string $expected) {
    User::factory()->create(['email' => 'amine@example.com']);

    $this->withHeader('Accept-Language', $language)
        ->postJson('/api/v1/auth/register', registrationPayload())
        ->assertUnprocessable()
        ->assertJsonPath('errors.email.0', $expected);
})->with([
    ['fr', 'Un compte existe déjà avec cette adresse e-mail.'],
    ['ar', 'يوجد حساب بهذا البريد الإلكتروني.'],
    ['en', 'The email has already been taken.'],
]);

test('every required field is reported', function () {
    $this->postJson('/api/v1/auth/register', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name', 'email', 'password']);
});

test('nothing is created when the workspace cannot be provisioned', function () {
    Plan::where('slug', 'starter')->delete();

    $this->postJson('/api/v1/auth/register', registrationPayload())
        ->assertInternalServerError()
        ->assertJsonPath('error.message', 'An internal error occurred.');

    expect(User::count())->toBe(0)->and(Workspace::count())->toBe(0);
});
