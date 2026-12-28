<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Models\PlatformLog;
use App\Models\User;
use App\Models\Workspace;
use App\Services\TwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    /**
     * Get authenticated user.
     */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $this->formatUser($user, $user->currentWorkspace),
        ]);
    }

    /**
     * Update user profile.
     */
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'avatar' => ['sometimes', 'nullable', 'string', 'max:255'],
            'locale' => ['sometimes', 'string', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        $user->update($request->only(['name', 'phone', 'avatar', 'locale', 'timezone']));

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $this->formatUser($user, $user->currentWorkspace),
        ]);
    }

    /**
     * Update user password.
     */
    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $validator = Validator::make($request->all(), [
            'current_password' => ['required'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_PASSWORD',
                    'message' => 'Current password is incorrect.',
                ]
            ], 400);
        }

        $user->update([
            'password' => Hash::make($request->password),
        ]);

        // Revoke all tokens except current
        $user->tokens()->where('id', '!=', $request->user()->currentAccessToken()->id)->delete();
        PlatformLog::record(PlatformLog::SECURITY, 'password_changed', $user);

        return response()->json([
            'message' => 'Password updated successfully. You have been logged out from other devices.',
        ]);
    }

    /**
     * Prepare la double authentification : secret a lire avec le telephone et codes de secours, montres
     * cette seule fois. Elle n'est exigee qu'apres confirmTwoFactor.
     */
    public function enableTwoFactor(Request $request, TwoFactor $twoFactor): JsonResponse
    {
        $user = $request->user();
        if ($user->hasTwoFactor()) {
            throw new ApiException(400, 'ALREADY_ENABLED', 'Two-factor authentication is already enabled.');
        }
        // Une session laissee ouverte ne doit pas suffire pour fermer le compte a son proprietaire
        $request->validate(['password' => ['required', 'string']]);
        if (!Hash::check($request->password, $user->password)) {
            throw new ApiException(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
        }
        ['secret' => $secret, 'uri' => $uri, 'recovery_codes' => $codes] = $twoFactor->prepare($user);

        return response()->json([
            'message' => 'Two-factor authentication prepared. Save your recovery codes, then confirm with a code.',
            'secret' => $secret,
            'qr_code' => $uri,
            'recovery_codes' => $codes,
        ]);
    }

    public function confirmTwoFactor(Request $request, TwoFactor $twoFactor): JsonResponse
    {
        $user = $request->user();
        $code = $request->validate(['code' => ['required', 'string', 'max:10']])['code'];
        if ($user->hasTwoFactor()) {
            throw new ApiException(400, 'ALREADY_ENABLED', 'Two-factor authentication is already enabled.');
        }
        if (!$twoFactor->confirm($user, $code)) {
            throw new ApiException(400, 'INVALID_CODE', 'Invalid two-factor authentication code.');
        }

        // Cette session vient de prouver le second facteur ; les autres devront le faire
        $token = $user->currentAccessToken();
        $user->tokens()->whereKeyNot($token->getKey())->delete();
        $token->forceFill(['abilities' => ['*', EnsureSuperAdmin::ABILITY]])->save();
        PlatformLog::record(PlatformLog::SECURITY, 'two_factor_enabled', $user);

        return response()->json(['user' => $this->formatUser($user, $user->currentWorkspace)]);
    }

    /**
     * Disable two-factor authentication.
     */
    public function disableTwoFactor(Request $request, TwoFactor $twoFactor): JsonResponse
    {
        $user = $request->user();
        if (!$user->hasTwoFactor()) {
            throw new ApiException(400, 'NOT_ENABLED', 'Two-factor authentication is not enabled.');
        }
        $code = $request->validate(['code' => ['required', 'string', 'max:20']])['code'];
        if (!$twoFactor->verify($user, $code)) {
            throw new ApiException(400, 'INVALID_CODE', 'Invalid two-factor authentication code.');
        }

        $twoFactor->disable($user);
        $user->currentAccessToken()->forceFill(['abilities' => ['*']])->save();
        PlatformLog::record(PlatformLog::SECURITY, 'two_factor_disabled', $user);

        return response()->json([
            'message' => 'Two-factor authentication disabled.',
            'user' => $this->formatUser($user, $user->currentWorkspace),
        ]);
    }

    /**
     * Format user response.
     */
    protected function formatUser(User $user, ?Workspace $workspace = null): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'avatar' => $user->avatar,
            'phone' => $user->phone,
            'locale' => $user->locale,
            'timezone' => $user->timezone,
            'email_verified_at' => $user->email_verified_at,
            'two_factor_enabled' => $user->hasTwoFactor(),
            'is_super_admin' => (bool) $user->is_super_admin,
            'is_active' => $user->is_active,
            'account' => $user->account,
            'last_login_at' => $user->last_login_at,
            'current_workspace' => $workspace ? [
                'id' => $workspace->id,
                'name' => $workspace->name,
                'slug' => $workspace->slug,
            ] : null,
        ];
    }
}