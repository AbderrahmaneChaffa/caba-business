<?php

use App\Http\Middleware\EnsureSuperAdmin;
use App\Models\User;
use App\Services\TwoFactor;
use Illuminate\Testing\TestResponse;

/** Appel avec un vrai jeton : les droits de la session comptent, pas seulement ceux du compte. */
function bearer(string $token, string $method, string $path, array $data = []): TestResponse
{
    app()->forgetInstance('current_workspace_id');
    app()->forgetInstance('current_workspace');
    app('auth')->forgetGuards();

    return test()->json($method, "/api/v1/{$path}", $data, ['Authorization' => "Bearer {$token}"]);
}

/** Compte SuperAdmin avec double authentification, et une session ouverte avec un code. @return array{User, string} */
function superAdmin(string $email = 'plateforme@example.test'): array
{
    $user = User::factory()->create(['email' => $email, 'email_verified_at' => now()]);
    $user->forceFill(['is_super_admin' => true])->save();
    app(TwoFactor::class)->prepare($user);
    $user->forceFill(['two_factor_confirmed_at' => now()])->save();

    return [$user, $user->createToken('test', ['*', EnsureSuperAdmin::ABILITY])->plainTextToken];
}
