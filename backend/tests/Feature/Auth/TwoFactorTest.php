<?php

use App\Models\User;
use App\Services\TwoFactor;
use Illuminate\Support\Facades\Hash;

uses()->group('auth', '2fa');

/** Double authentification deja confirmee par un premier code. @return array{User, string} */
function userWithTwoFactor(): array
{
    $user = User::factory()->create();
    $secret = app(TwoFactor::class)->prepare($user)['secret'];
    $user->forceFill(['two_factor_confirmed_at' => now()])->save();

    return [$user, $secret];
}

test('enable 2FA returns secret and QR code', function () {
    $user = User::factory()->create(['two_factor_secret' => null]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', ['password' => 'password123']);

    $response->assertStatus(200)
        ->assertJsonStructure([
            'message',
            'secret',
            'qr_code',
            'recovery_codes',
        ]);

    expect($response['secret'])->not->toBeEmpty();
    expect($response['qr_code'])->toContain('otpauth://totp/');
    expect($response['recovery_codes'])->toHaveCount(10);

    $user->refresh();
    expect($user->two_factor_secret)->not->toBeNull();
});

test('enable 2FA fails when already enabled', function () {
    [$user] = userWithTwoFactor();

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', ['password' => 'password123']);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'ALREADY_ENABLED',
                'message' => 'Two-factor authentication is already enabled.',
            ]
        ]);
});

test('disable 2FA with valid TOTP code', function () {
    [$user, $secret] = userWithTwoFactor();

    $code = app(TwoFactor::class)->currentCode($secret);

    $response = $this->withToken($user->createToken('test')->plainTextToken)
        ->deleteJson('/api/v1/user/two-factor', ['code' => $code]);

    $response->assertStatus(200)
        ->assertJson(['message' => 'Two-factor authentication disabled.']);

    $user->refresh();
    expect($user->two_factor_secret)->toBeNull();
    expect($user->two_factor_recovery_codes)->toBeNull();
});

test('disable 2FA fails with invalid TOTP code', function () {
    [$user] = userWithTwoFactor();

    $response = $this->withToken($user->createToken('test')->plainTextToken)
        ->deleteJson('/api/v1/user/two-factor', ['code' => '000000']);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_CODE',
                'message' => 'Invalid two-factor authentication code.',
            ]
        ]);
});

test('disable 2FA requires code', function () {
    [$user] = userWithTwoFactor();

    $response = $this->withToken($user->createToken('test')->plainTextToken)
        ->deleteJson('/api/v1/user/two-factor', []);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['code']);
});

test('disable 2FA fails when not enabled', function () {
    $user = User::factory()->create(['two_factor_secret' => null]);

    $response = $this->withToken($user->createToken('test')->plainTextToken)
        ->deleteJson('/api/v1/user/two-factor', ['code' => '123456']);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'NOT_ENABLED',
                'message' => 'Two-factor authentication is not enabled.',
            ]
        ]);
});
