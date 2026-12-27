<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use PragmaRX\Google2FA\Google2FA;

uses()->group('auth', '2fa');

test('enable 2FA returns secret and QR code', function () {
    $user = User::factory()->create(['two_factor_secret' => null]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor');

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
    $user = User::factory()->create(['two_factor_secret' => encrypt('testsecret')]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor');

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'ALREADY_ENABLED',
                'message' => 'Two-factor authentication is already enabled.',
            ]
        ]);
});

test('disable 2FA with valid TOTP code', function () {
    $google2fa = new Google2FA();
    $secret = $google2fa->generateSecretKey();
    $user = User::factory()->create(['two_factor_secret' => encrypt($secret)]);

    $code = $google2fa->getCurrentOTP($secret);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', ['code' => $code]);

    $response->assertStatus(200)
        ->assertJson(['message' => 'Two-factor authentication disabled.']);

    $user->refresh();
    expect($user->two_factor_secret)->toBeNull();
    expect($user->two_factor_recovery_codes)->toBeNull();
});

test('disable 2FA fails with invalid TOTP code', function () {
    $google2fa = new Google2FA();
    $secret = $google2fa->generateSecretKey();
    $user = User::factory()->create(['two_factor_secret' => encrypt($secret)]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', ['code' => '000000']);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'INVALID_CODE',
                'message' => 'Invalid two-factor authentication code.',
            ]
        ]);
});

test('disable 2FA requires code', function () {
    $user = User::factory()->create(['two_factor_secret' => encrypt('testsecret')]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', []);

    $response->assertStatus(422)
        ->assertJsonValidationErrors(['code']);
});

test('disable 2FA fails when not enabled', function () {
    $user = User::factory()->create(['two_factor_secret' => null]);

    $response = $this->actingAs($user)
        ->postJson('/api/v1/user/two-factor', ['code' => '123456']);

    $response->assertStatus(400)
        ->assertJson([
            'error' => [
                'code' => 'NOT_ENABLED',
                'message' => 'Two-factor authentication is not enabled.',
            ]
        ]);
});