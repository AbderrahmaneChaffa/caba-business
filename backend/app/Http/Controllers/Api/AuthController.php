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
use Illuminate\Support\Str;
use Illuminate\Auth\Events\Registered;

class AuthController extends Controller
{
    /**
     * Register a new user.
     */
    public function register(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'locale' => ['sometimes', 'string', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The given data was invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'locale' => $request->locale ?? 'fr',
            'timezone' => $request->timezone ?? 'Africa/Algiers',
            'email_verified_at' => null,
        ]);

        // Dispatch Registered event
        event(new Registered($user));

        // Create default workspace for the user
        $workspace = Workspace::create([
            'name' => $user->name . '\'s Workspace',
            'slug' => Str::slug($user->name . '-workspace') . '-' . Str::random(6),
            'owner_id' => $user->id,
            'default_currency' => 'DZD',
            'default_locale' => $request->locale ?? 'fr',
            'timezone' => $request->timezone ?? 'Africa/Algiers',
            'status' => 'trial',
            'trial_ends_at' => now()->addDays(14),
        ]);

        // Get owner role
        $ownerRole = Role::where('name', 'owner')->whereNull('workspace_id')->first();

        // Add user as owner of workspace
        WorkspaceMember::create([
            'workspace_id' => $workspace->id,
            'user_id' => $user->id,
            'role_id' => $ownerRole->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        // Create workspace settings
        \App\Models\WorkspaceSetting::create([
            'workspace_id' => $workspace->id,
        ]);

        // Send email verification
        $user->sendEmailVerificationNotification();

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'message' => 'Registration successful. Please verify your email.',
            'user' => $this->formatUser($user, $workspace),
            'workspace' => $workspace,
            'token' => $token,
            'token_type' => 'Bearer',
        ], 201);
    }

    /**
     * Login user.
     */
    public function login(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email'],
            'password' => ['required'],
            'remember' => ['sometimes', 'boolean'],
            'workspace_id' => ['sometimes', 'uuid', 'exists:workspaces,id'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The given data was invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        if (!Auth::attempt($request->only('email', 'password'), $request->boolean('remember'))) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'The provided credentials are incorrect.',
                ]
            ], 401);
        }

        $user = Auth::user();

        if (!$user->is_active) {
            Auth::logout();
            return response()->json([
                'error' => [
                    'code' => 'ACCOUNT_DEACTIVATED',
                    'message' => 'Your account has been deactivated. Please contact support.',
                ]
            ], 403);
        }

        // Check 2FA
        if ($user->two_factor_secret) {
            return response()->json([
                'message' => 'Two-factor authentication required.',
                'requires_two_factor' => true,
                'user' => $this->formatUser($user),
            ], 200);
        }

        // Get user's workspaces
        $workspaces = $user->workspaces()
            ->where('workspace_members.status', 'active')
            ->whereNull('workspaces.deleted_at')
            ->get();

        // If workspace_id provided, validate access
        $selectedWorkspace = null;
        if ($request->workspace_id) {
            $selectedWorkspace = $workspaces->where('id', $request->workspace_id)->first();
            if (!$selectedWorkspace) {
                return response()->json([
                    'error' => [
                        'code' => 'WORKSPACE_ACCESS_DENIED',
                        'message' => 'You do not have access to this workspace.',
                    ]
                ], 403);
            }
        } elseif ($workspaces->count() === 1) {
            $selectedWorkspace = $workspaces->first();
        }

        $user->update(['last_login_at' => now()]);

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'message' => 'Login successful.',
            'user' => $this->formatUser($user, $selectedWorkspace),
            'workspaces' => $workspaces,
            'selected_workspace' => $selectedWorkspace,
            'token' => $token,
            'token_type' => 'Bearer',
        ]);
    }

    /**
     * Logout user.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logged out successfully.',
        ]);
    }

    /**
     * Forgot password.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The given data was invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Always return success to prevent email enumeration
        $status = \Illuminate\Support\Facades\Password::sendResetLink(
            $request->only('email')
        );

        return response()->json([
            'message' => 'If the email exists, a password reset link has been sent.',
        ]);
    }

    /**
     * Reset password.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'token' => ['required'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The given data was invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $status = \Illuminate\Support\Facades\Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function ($user, $password) {
                $user->forceFill([
                    'password' => Hash::make($password),
                ])->setRememberToken(Str::random(60));
                $user->save();
            }
        );

        if ($status === \Illuminate\Support\Facades\Password::PASSWORD_RESET) {
            return response()->json([
                'message' => 'Password has been reset successfully.',
            ]);
        }

        return response()->json([
            'error' => [
                'code' => 'INVALID_TOKEN',
                'message' => 'The provided token is invalid or has expired.',
            ]
        ], 400);
    }

    /**
     * Verify email.
     */
    public function verifyEmail(Request $request, string $id): JsonResponse
    {
        // Validate signature (includes expiration check)
        if (!$request->hasValidSignature()) {
            return response()->json([
                'error' => [
                    'code' => 'SIGNATURE_EXPIRED',
                    'message' => 'This verification link has expired.',
                ]
            ], 403);
        }

        $validator = Validator::make(array_merge($request->all(), ['id' => $id]), [
            'id' => ['required', 'uuid'],
            'hash' => ['required'],
            'signature' => ['required'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The given data was invalid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::findOrFail($id);

        if (!hash_equals((string) $request->hash, sha1($user->getEmailForVerification()))) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_HASH',
                    'message' => 'Invalid verification link.',
                ]
            ], 400);
        }

        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Email already verified.',
            ]);
        }

        $user->markEmailAsVerified();

        return response()->json([
            'message' => 'Email verified successfully.',
            'user' => $this->formatUser($user),
        ]);
    }

    /**
     * Resend verification email.
     */
    public function resendVerification(Request $request): JsonResponse
    {
        if ($request->user()->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Email already verified.',
            ]);
        }

        $request->user()->sendEmailVerificationNotification();

        return response()->json([
            'message' => 'Verification email sent.',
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