<?php

use App\Models\User;
use App\Support\BrowserSession;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Cookie;

beforeEach(function () {
    $this->user = User::factory()->create(['email' => 'amina@example.test', 'password' => Hash::make('Motdepasse-2026'), 'email_verified_at' => now()]);
});

function signIn(bool $remember = false, string $url = '/api/v1/auth/login'): TestResponse
{
    return test()->withHeader(BrowserSession::HEADER, 'new')
        ->postJson($url, ['email' => 'amina@example.test', 'password' => 'Motdepasse-2026', 'remember' => $remember]);
}

function cookieOf(TestResponse $response, string $name): Cookie
{
    return collect($response->headers->getCookies())->sole(fn (Cookie $cookie) => $cookie->getName() === $name);
}

/** Demande telle que le navigateur l'envoie, avec ou sans l'en-tete de l'application. */
function browse(string $method, string $path, string $token, ?string $session): TestResponse
{
    app('auth')->forgetGuards();
    $server = array_filter(['HTTP_X_SESSION' => $session, 'HTTP_ACCEPT' => 'application/json', 'CONTENT_TYPE' => 'application/json']);

    return test()->flushHeaders()->call($method, "/api/v1/{$path}", cookies: [BrowserSession::COOKIE => $token], server: $server, content: '{}');
}

test('l application web ne recoit jamais son jeton dans la reponse', function () {
    $response = signIn()->assertOk()->assertJsonMissingPath('token')->assertJsonPath('user.email', 'amina@example.test');
    $token = cookieOf($response, BrowserSession::COOKIE);
    $marker = cookieOf($response, BrowserSession::MARKER);

    expect($token->isHttpOnly())->toBeTrue()
        ->and($token->getSameSite())->toBe('strict')
        ->and($token->getPath())->toBe('/api')
        // Sans « Se souvenir de moi », tout s'efface a la fermeture du navigateur
        ->and($token->getExpiresTime())->toBe(0)
        ->and($marker->isHttpOnly())->toBeFalse()
        ->and($marker->getExpiresTime())->toBe(0)
        ->and($marker->getValue())->toBe($this->user->tokens()->sole()->getKey() . '.0')
        ->and($response->getContent())->not->toContain(explode('|', $token->getValue())[1]);
});

test('le cookie n ouvre rien sans l en-tete de l application, ni avec celui d une autre session', function () {
    $token = cookieOf(signIn(), BrowserSession::COOKIE)->getValue();
    $id = explode('|', $token)[0];

    browse('GET', 'user', $token, $id)->assertOk()->assertJsonPath('user.email', 'amina@example.test');
    foreach ([null, 'new', '1' . $id, ''] as $other) {
        browse('GET', 'user', $token, $other)->assertUnauthorized();
        // Formulaire piege sur un autre site : le navigateur joindrait au mieux le cookie, jamais l'en-tete
        browse('POST', 'auth/logout', $token, $other)->assertUnauthorized();
    }
    expect($this->user->tokens()->count())->toBe(1);
});

test('« Se souvenir de moi » garde la session sept jours, et quatre heures pour l administration', function () {
    $this->freezeSecond();
    $response = signIn(remember: true);
    expect(cookieOf($response, BrowserSession::COOKIE)->getExpiresTime())->toBe(now()->addDays(7)->timestamp)
        ->and(cookieOf($response, BrowserSession::MARKER)->getValue())->toEndWith('.1')
        ->and(cookieOf($response, BrowserSession::MARKER)->getExpiresTime())->toBe(now()->addDays(30)->timestamp);

    $this->user->forceFill(['is_super_admin' => true])->save();
    $response = signIn(remember: true);
    expect(cookieOf($response, BrowserSession::COOKIE)->getExpiresTime())->toBe(now()->addHours(4)->timestamp)
        ->and(cookieOf($response, BrowserSession::MARKER)->getExpiresTime())->toBe(now()->addHours(4)->timestamp);
});

test('en HTTPS, les cookies ne partent jamais en clair', function () {
    $response = signIn(url: 'https://localhost/api/v1/auth/login');

    expect(cookieOf($response, BrowserSession::COOKIE)->isSecure())->toBeTrue()
        ->and(cookieOf($response, BrowserSession::MARKER)->isSecure())->toBeTrue()
        ->and(cookieOf(signIn(url: 'http://localhost/api/v1/auth/login'), BrowserSession::COOKIE)->isSecure())->toBeFalse();
});

test('se deconnecter revoque le jeton et efface les deux cookies', function () {
    $token = cookieOf(signIn(), BrowserSession::COOKIE)->getValue();
    $id = explode('|', $token)[0];
    $response = browse('POST', 'auth/logout', $token, $id)->assertOk();

    expect(cookieOf($response, BrowserSession::COOKIE)->isCleared())->toBeTrue()
        ->and(cookieOf($response, BrowserSession::MARKER)->isCleared())->toBeTrue()
        ->and($this->user->tokens()->count())->toBe(0);
    browse('GET', 'user', $token, $id)->assertUnauthorized();
});

test('l inscription ouvre la session de la meme facon', function () {
    $response = $this->withHeader(BrowserSession::HEADER, 'new')->postJson('/api/v1/auth/register', [
        'name' => 'Karim', 'email' => 'karim@example.test', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026',
    ])->assertCreated()->assertJsonMissingPath('token');

    expect(cookieOf($response, BrowserSession::COOKIE)->isHttpOnly())->toBeTrue();
});

test('un autre client de l API recoit son jeton, sans cookie', function () {
    $response = $this->postJson('/api/v1/auth/login', ['email' => 'amina@example.test', 'password' => 'Motdepasse-2026'])->assertOk()->assertJsonPath('token_type', 'Bearer');

    expect($response->headers->getCookies())->toBe([]);
    app('auth')->forgetGuards();
    $this->withToken($response->json('token'))->getJson('/api/v1/user')->assertOk();
});
