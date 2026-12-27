<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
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
        $workspace = app('current_workspace');

        return response()->json([
            'user' => $this->formatUser($user, $workspace),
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
            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'details' => $validator->errors(),
                ]
            ], 422);
        }

        $user->update($request->only(['name', 'phone', 'avatar', 'locale', 'timezone']));

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $this->formatUser($user),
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
            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'details' => $validator->errors(),
                ]
            ], 422);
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

        return response()->json([
            'message' => 'Password updated successfully. You have been logged out from other devices.',
        ]);
    }

    /**
     * Enable two-factor authentication.
     */
    public function enableTwoFactor(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->two_factor_secret) {
            return response()->json([
                'error' => [
                    'code' => 'ALREADY_ENABLED',
                    'message' => 'Two-factor authentication is already enabled.',
                ]
            ], 400);
        }

        $secret = \PragmaRX\Google2FA\Google2FA::generateSecretKey();
        $recoveryCodes = collect(range(1, 10))->map(fn() => Str::random(8))->toArray();

        $user->update([
            'two_factor_secret' => encrypt($secret),
            'two_factor_recovery_codes' => $recoveryCodes,
        ]);

        $qrCodeUrl = \PragmaRX\Google2FA\Google2FA::getQRCodeUrl(
            config('app.name'),
            $user->email,
            $secret
        );

        return response()->json([
            'message' => 'Two-factor authentication enabled. Save your recovery codes.',
            'secret' => $secret,
            'qr_code' => $qrCodeUrl,
            'recovery_codes' => $recoveryCodes,
        ]);
    }

    /**
     * Disable two-factor authentication.
     */
    public function disableTwoFactor(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->two_factor_secret) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_ENABLED',
                    'message' => 'Two-factor authentication is not enabled.',
                ]
            ], 400);
        }

        $validator = Validator::make($request->all(), [
            'code' => ['required', 'string', 'size:6'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'error' => [
                    'code' => 'VALIDATION_ERROR',
                    'message' => 'The given data was invalid.',
                    'details' => $validator->errors(),
                ]
            ], 422);
        }

        $google2fa = new \PragmaRX\Google2FA\Google2FA();
        $secret = decrypt($user->two_factor_secret);

        if (!$google2fa->verifyKey($secret, $request->code)) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_CODE',
                    'message' => 'Invalid two-factor authentication code.',
                ]
            ], 400);
        }

        $user->update([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
        ]);

        return response()->json([
            'message' => 'Two-factor authentication disabled.',
        ]);
    }

    /**
     * Get user settings.
     */
    public function settings(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'settings' => $user->settings ?? [],
        ]);
    }

    /**
     * Update user settings.
     */
    public function updateSettings(Request $request): JsonResponse
    {
        $user = $request->user();

        $settings = array_merge($user->settings ?? [], $request->all());

        $user->update(['settings' => $settings]);

        return response()->json([
            'message' => 'Settings updated successfully.',
            'settings' => $settings,
        ]);
    }

    /**
     * Update user preferences.
     */
    public function updatePreferences(Request $request): JsonResponse
    {
        $user = $request->user();

        $preferences = array_merge($user->preferences ?? [], $request->all());

        $user->update(['preferences' => $preferences]);

        return response()->json([
            'message' => 'Preferences updated successfully.',
            'preferences' => $preferences,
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
            'two_factor_enabled' => !is_null($user->two_factor_secret),
            'is_active' => $user->is_active,
            'last_login_at' => $user->last_login_at,
            'current_workspace' => $workspace ? [
                'id' => $workspace->id,
                'name' => $workspace->name,
                'slug' => $workspace->slug,
            ] : null,
        ];
    }
}