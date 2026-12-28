<?php

use App\Models\PlatformLog;
use App\Models\User;
use App\Services\TwoFactor;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->user = User::factory()->create(['email' => 'amina@example.test', 'password' => Hash::make('Motdepasse-2026'), 'email_verified_at' => now()]);
    $this->login = fn (?string $code = null) => bearer('', 'POST', 'auth/login', ['email' => 'amina@example.test', 'password' => 'Motdepasse-2026', 'code' => $code]);
    $this->codes = app(TwoFactor::class);
});

/** @return array{secret: string, recovery: list<string>, token: string} */
function activateTwoFactor(): array
{
    $token = (test()->login)()->assertOk()->json('token');
    $prepared = bearer($token, 'POST', 'user/two-factor', ['password' => 'Motdepasse-2026'])->assertOk();
    $secret = $prepared->json('secret');
    bearer($token, 'POST', 'user/two-factor/confirm', ['code' => test()->codes->currentCode($secret)])->assertOk()->assertJsonPath('user.two_factor_enabled', true);

    return ['secret' => $secret, 'recovery' => $prepared->json('recovery_codes'), 'token' => $token];
}

test('les codes suivent la RFC 6238', function () {
    // Vecteurs de la RFC, secret « 12345678901234567890 » en base 32, tronques a 6 chiffres
    $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    foreach ([59 => '287082', 1111111109 => '081804', 1111111111 => '050471', 1234567890 => '005924', 2000000000 => '279037'] as $time => $code) {
        $this->travelTo(\Carbon\Carbon::createFromTimestamp($time));
        expect($this->codes->currentCode($secret))->toBe($code);
    }
});

test('la connexion exige un code une fois la double authentification confirmee, pas avant', function () {
    $token = ($this->login)()->json('token');
    bearer($token, 'POST', 'user/two-factor', ['password' => 'mauvais'])->assertStatus(400)->assertJsonPath('error.code', 'INVALID_PASSWORD');
    $prepared = bearer($token, 'POST', 'user/two-factor', ['password' => 'Motdepasse-2026'])->assertOk()->json();
    expect($prepared['qr_code'])->toStartWith('otpauth://totp/')->toContain($prepared['secret'])
        ->and($this->user->refresh()->two_factor_secret)->not->toContain($prepared['secret'])
        ->and(json_encode($this->user->two_factor_recovery_codes))->not->toContain($prepared['recovery_codes'][0]);

    // Prepare mais pas confirme : la personne n'est pas bloquee
    ($this->login)()->assertOk()->assertJsonStructure(['token']);
    bearer($token, 'POST', 'user/two-factor/confirm', ['code' => '000000'])->assertStatus(400)->assertJsonPath('error.code', 'INVALID_CODE');
    $other = $this->user->createToken('autre appareil')->plainTextToken;
    bearer($token, 'POST', 'user/two-factor/confirm', ['code' => $this->codes->currentCode($prepared['secret'])])->assertOk();
    bearer($other, 'GET', 'user')->assertUnauthorized();
    bearer($token, 'GET', 'user')->assertOk()->assertJsonPath('user.two_factor_enabled', true);

    $this->travel(2)->minutes();
    ($this->login)()->assertOk()->assertJson(['requires_two_factor' => true])->assertJsonMissing(['email' => 'amina@example.test'])->assertJsonMissingPath('token');
    ($this->login)('123')->assertUnauthorized()->assertJsonPath('error.code', 'INVALID_CODE');
    ($this->login)($this->codes->currentCode($prepared['secret']))->assertOk()->assertJsonStructure(['token']);
});

test('un code ne sert qu une fois, un code de secours aussi', function () {
    ['secret' => $secret, 'recovery' => $recovery] = activateTwoFactor();
    $this->travel(2)->minutes();

    $code = $this->codes->currentCode($secret);
    ($this->login)($code)->assertOk();
    ($this->login)($code)->assertUnauthorized();
    $this->travel(2)->minutes();

    ($this->login)($recovery[3])->assertOk();
    ($this->login)($recovery[3])->assertUnauthorized();
    expect($this->user->refresh()->two_factor_recovery_codes)->toHaveCount(9);
});

test('les essais de codes sont limites par compte, meme depuis plusieurs adresses', function () {
    ['secret' => $secret] = activateTwoFactor();
    foreach (range(1, 9) as $try) {
        $this->withServerVariables(['REMOTE_ADDR' => "10.0.0.{$try}"]);
        ($this->login)('000000')->assertUnauthorized();
    }
    $this->travel(2)->minutes();
    $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.99']);
    ($this->login)($this->codes->currentCode($secret))->assertStatus(429);
    // L'attente est finie : le compteur expire de lui-meme au bout d'un quart d'heure
    expect(RateLimiter::availableIn(TwoFactor::attemptsKey($this->user)))->toBeGreaterThan(0)->toBeLessThanOrEqual(900);
    RateLimiter::clear(TwoFactor::attemptsKey($this->user));
    ($this->login)($this->codes->currentCode($secret))->assertOk();
});

test('la desactivation demande un code et le journal en garde la trace sans aucun secret', function () {
    ['secret' => $secret, 'token' => $token, 'recovery' => $recovery] = activateTwoFactor();
    $this->travel(2)->minutes();
    bearer($token, 'DELETE', 'user/two-factor', ['code' => '000000'])->assertStatus(400);
    bearer($token, 'DELETE', 'user/two-factor', ['code' => $this->codes->currentCode($secret)])->assertOk();
    ($this->login)()->assertOk()->assertJsonStructure(['token']);

    $log = PlatformLog::orderBy('created_at')->get();
    expect($log->pluck('event')->all())->toContain('login', 'two_factor_enabled', 'two_factor_disabled');
    foreach (['Motdepasse-2026', $secret, $recovery[0]] as $private) {
        expect($log->toJson())->not->toContain($private);
    }
});

test('un nouveau telephone enregistre aussitot apres l ancien donne un code valable', function () {
    ['token' => $token, 'recovery' => $recovery] = activateTwoFactor();
    bearer($token, 'DELETE', 'user/two-factor', ['code' => $recovery[0]])->assertOk();

    // Dans la meme periode de 30 secondes que le code de l'ancien telephone
    expect(activateTwoFactor()['secret'])->not->toBeEmpty();
});
