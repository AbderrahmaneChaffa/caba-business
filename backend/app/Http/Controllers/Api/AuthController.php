<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Exceptions\ApiException;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Services\TeamService;
use App\Services\TwoFactor;
use App\Services\WorkspaceProvisioner;
use App\Support\BrowserSession;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Illuminate\Support\Str;
use Illuminate\Auth\Events\Registered;
use Throwable;

class AuthController extends Controller
{
    public function __construct(
        private readonly WorkspaceProvisioner $provisioner,
        private readonly TeamService $team,
        private readonly TwoFactor $twoFactor,
    ) {
    }

    /**
     * Register a new user.
     */
    public function register(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);

        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:255'],
            'workspace_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'locale' => ['sometimes', 'string', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50', 'timezone'],
            'invitation_token' => ['sometimes', 'string'],
            // « customer » : achete sur Caba Market, sans espace de travail
            'account' => ['sometimes', 'in:merchant,customer'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        $settings = SystemSetting::current();
        $isCustomer = $request->input('account') === 'customer' && !$request->filled('invitation_token');

        // Une invitation reste valable : la place est deja prevue
        if (!$request->filled('invitation_token') && !$settings[$isCustomer ? 'market_open' : 'registrations_open']) {
            throw new ApiException(403, 'REGISTRATION_CLOSED', 'New registrations are temporarily closed.');
        }

        // Une personne invitee rejoint l'espace de l'invitation : aucun autre n'est cree a son nom
        $invitation = $request->filled('invitation_token')
            ? WorkspaceInvitation::usable()->where('token', $request->invitation_token)->first()
                ?? throw new ApiException(410, 'INVITATION_INVALID', 'This invitation is no longer valid.')
            : null;

        try {
            // Tout ou rien : un commercant sans workspace ne pourrait rien faire et bloquerait l'adresse e-mail
            [$user, $workspace] = DB::transaction(function () use ($request, $invitation, $isCustomer) {
                $user = User::create([
                    'name' => $request->name,
                    'email' => $request->email,
                    'password' => Hash::make($request->password),
                    'locale' => $request->locale ?? 'fr',
                    'timezone' => $request->timezone ?? 'Africa/Algiers',
                    'account' => $isCustomer ? 'customer' : 'merchant',
                ]);

                if ($invitation) {
                    Auth::setUser($user);
                    $this->team->accept($invitation, $user);

                    return [$user, $invitation->workspace];
                }

                if ($isCustomer) {
                    return [$user, null];
                }

                $workspace = $this->provisioner->create($user, [
                    'name' => $request->workspace_name ?: __('workspace.default_name', ['name' => $user->name], $user->locale),
                ]);

                return [$user, $workspace];
            });
        } catch (UniqueConstraintViolationException) {
            // Deux envois simultanes du meme formulaire passent tous deux la validation
            return $this->validationError(['email' => [__('validation.custom.email.unique')]]);
        }

        // Valeurs par defaut posees par la base (is_active)
        $user->refresh();

        // L'envoi est mis en file d'attente par le listener. Le compte existe deja : une panne de la
        // file est journalisee et signalee au client, qui peut demander un nouvel envoi.
        $emailQueued = true;
        try {
            event(new Registered($user));
        } catch (Throwable $e) {
            report($e);
            $emailQueued = false;
        }

        return $this->openSession($request, $user, false, [
            'message' => 'Registration successful. Please verify your email.',
            'user' => $this->formatUser($user, $workspace),
            'workspace' => $workspace,
            'verification_email_queued' => $emailQueued,
        ], 201);
    }

    /**
     * Login user.
     */
    public function login(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);

        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email'],
            'password' => ['required'],
            'remember' => ['sometimes', 'boolean'],
            'workspace_id' => ['sometimes', 'uuid', 'exists:workspaces,id'],
            'code' => ['sometimes', 'nullable', 'string', 'max:20'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        // Verification seule : l'API est authentifiee par jeton, aucune session web n'est ouverte
        $credentials = $request->only('email', 'password');
        $guard = Auth::guard('web');

        if (!$guard->validate($credentials)) {
            event(new Failed('sanctum', $guard->getLastAttempted(), $credentials));

            return response()->json([
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'The provided credentials are incorrect.',
                ]
            ], 401);
        }

        $user = $guard->getLastAttempted();

        if (!$user->is_active) {
            return response()->json([
                'error' => [
                    'code' => 'ACCOUNT_DEACTIVATED',
                    'message' => 'Your account has been deactivated. Please contact support.',
                ]
            ], 403);
        }

        // Le mot de passe est juste : rien d'autre n'est dit du compte avant le code
        if ($user->hasTwoFactor() && !$request->filled('code')) {
            return response()->json([
                'message' => 'Two-factor authentication required.',
                'requires_two_factor' => true,
            ]);
        }
        if ($user->hasTwoFactor() && !$this->twoFactor->verify($user, $request->code)) {
            event(new Failed('sanctum', $user, ['email' => $user->email]));

            throw new ApiException(401, 'INVALID_CODE', 'Invalid two-factor authentication code.');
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

        event(new Login('sanctum', $user, $request->boolean('remember')));

        return $this->openSession($request, $user, $request->boolean('remember'), [
            'message' => 'Login successful.',
            'user' => $this->formatUser($user, $selectedWorkspace),
            'workspaces' => $workspaces,
            'selected_workspace' => $selectedWorkspace,
        ]);
    }

    /**
     * Logout user.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();
        event(new Logout('sanctum', $request->user()));

        return BrowserSession::close($request, response()->json([
            'message' => 'Logged out successfully.',
        ]));
    }

    /**
     * Forgot password.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);

        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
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
        $this->normalizeEmail($request);

        $validator = Validator::make($request->all(), [
            'token' => ['required'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        $status = \Illuminate\Support\Facades\Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function ($user, $password) {
                $user->forceFill([
                    'password' => Hash::make($password),
                ])->setRememberToken(Str::random(60));
                $user->save();

                // Un mot de passe reinitialise ferme toutes les sessions ouvertes
                $user->tokens()->delete();
                event(new PasswordReset($user));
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
        // Les liens envoyes par e-mail portent une signature relative (voir VerifyEmail)
        if (!$request->hasValidSignature() && !$request->hasValidRelativeSignature()) {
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
            return $this->validationError($validator->errors()->toArray());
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
     * L'unicite est sensible a la casse sous PostgreSQL : une seule ecriture par adresse.
     */
    protected function normalizeEmail(Request $request): void
    {
        if (is_string($request->email)) {
            $request->merge(['email' => Str::lower(trim($request->email))]);
        }
    }

    /**
     * Sans « Se souvenir de moi », le jeton expire apres 12 heures. Avec, la duree est celle
     * de SANCTUM_EXPIRATION. Une session d'administration ne dure jamais plus de 4 heures.
     *
     * @param  array<string, mixed>  $body
     */
    private function openSession(Request $request, User $user, bool $remember, array $body, int $status = 200): JsonResponse
    {
        $token = $user->createToken(
            'auth-token',
            $user->hasTwoFactor() ? ['*', EnsureSuperAdmin::ABILITY] : ['*'],
            match (true) {
                $user->is_super_admin => now()->addHours(4),
                $remember => null,
                default => now()->addHours(12),
            },
        );

        return BrowserSession::isAskedBy($request)
            ? BrowserSession::open($request, response()->json($body, $status), $token, $remember)
            : response()->json([...$body, 'token' => $token->plainTextToken, 'token_type' => 'Bearer'], $status);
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