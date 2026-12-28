<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use App\Models\User;
use App\Models\WorkspaceMember;
use App\Services\TwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;

/** Comptes de la plateforme. Aucun mot de passe, code ou jeton n'est lisible ni modifiable d'ici. */
class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,suspended,unverified,admin'],
            // Acheteur de Caba Market, ou commercant
            'account' => ['sometimes', 'in:merchant,customer'],
        ]);
        $query = User::query()->withCount(['workspaceMemberships as workspaces_count'])
            ->when($data['account'] ?? null, fn ($query, $account) => $query->where('account', $account));
        if (isset($data['search'])) {
            $this->search($query, $data['search'], ['name', 'email', 'phone']);
        }
        match ($data['status'] ?? null) {
            'active' => $query->where('is_active', true)->whereNotNull('email_verified_at'),
            'suspended' => $query->where('is_active', false),
            'unverified' => $query->whereNull('email_verified_at'),
            'admin' => $query->where('is_super_admin', true),
            default => null,
        };
        $page = $query->latest()->orderBy('id')->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map($this->format(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    public function show(User $user): JsonResponse
    {
        $memberships = $user->workspaceMemberships()->with(['workspace' => fn ($query) => $query->withTrashed(), 'role'])->get();
        $logs = PlatformLog::with('user')->where(fn ($query) => $query->where('user_id', $user->id)
            ->orWhere(fn ($target) => $target->where('target_type', 'User')->where('target_id', $user->id)))
            ->latest('created_at')->limit(20)->get();

        return response()->json(['data' => [
            ...$this->format($user),
            'phone' => $user->phone,
            'locale' => $user->locale,
            'timezone' => $user->timezone,
            'sessions' => $user->tokens()->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))->count(),
            'workspaces' => $memberships->map(fn (WorkspaceMember $member) => [
                'id' => $member->workspace->id,
                'name' => $member->workspace->name,
                'role' => $member->role?->name,
                'status' => $member->status,
                'is_owner' => $member->workspace->owner_id === $user->id,
            ]),
            'logs' => $logs->map(LogController::format(...)),
        ]]);
    }

    /** Un compte suspendu perd l'acces immediatement ; ses donnees et celles de ses espaces restent. */
    public function updateStatus(Request $request, User $user): JsonResponse
    {
        $data = $request->validate(['is_active' => ['required', 'boolean'], 'reason' => ['required', 'string', 'max:500']]);
        $this->ensureOrdinary($user);

        DB::transaction(function () use ($user, $data) {
            $user->update(['is_active' => $data['is_active']]);
            if (!$data['is_active']) {
                $user->tokens()->delete();
            }
            PlatformLog::record(PlatformLog::ADMIN, $data['is_active'] ? 'user_reactivated' : 'user_suspended', $user, reason: $data['reason']);
        });

        return $this->show($user->refresh());
    }

    public function sendVerification(User $user): JsonResponse
    {
        if ($user->hasVerifiedEmail()) {
            throw new ApiException(400, 'ALREADY_VERIFIED', 'This email address is already verified.');
        }
        $user->sendEmailVerificationNotification();
        PlatformLog::record(PlatformLog::ADMIN, 'verification_sent', $user);

        return $this->show($user);
    }

    /** La personne choisit son mot de passe elle-meme, depuis sa boite aux lettres. */
    public function sendPasswordLink(User $user): JsonResponse
    {
        if (Password::sendResetLink(['email' => $user->email]) !== Password::RESET_LINK_SENT) {
            throw new ApiException(429, 'RATE_LIMITED', 'A link has just been sent. Please wait a minute.', ['retry_after' => 60]);
        }
        PlatformLog::record(PlatformLog::ADMIN, 'password_link_sent', $user);

        return $this->show($user);
    }

    public function closeSessions(User $user): JsonResponse
    {
        $this->ensureOrdinary($user);
        $user->tokens()->delete();
        PlatformLog::record(PlatformLog::ADMIN, 'sessions_closed', $user);

        return $this->show($user);
    }

    /** Telephone perdu : la personne se reconnecte avec son seul mot de passe, puis peut tout reactiver. */
    public function resetTwoFactor(Request $request, User $user, TwoFactor $twoFactor): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $this->ensureOrdinary($user);
        if (!$user->hasTwoFactor()) {
            throw new ApiException(400, 'NOT_ENABLED', 'Two-factor authentication is not enabled.');
        }

        DB::transaction(function () use ($user, $data, $twoFactor) {
            $twoFactor->disable($user);
            $user->tokens()->delete();
            PlatformLog::record(PlatformLog::ADMIN, 'two_factor_reset', $user, reason: $data['reason']);
        });

        return $this->show($user->refresh());
    }

    /** Les comptes d'administration ne se gerent que depuis le serveur : aucun ne peut en ecarter un autre. */
    private function ensureOrdinary(User $user): void
    {
        if ($user->is_super_admin) {
            throw new ApiException(400, 'CANNOT_MODIFY_ADMIN', 'Platform administrators are managed from the server only.');
        }
    }

    /** @return array<string, mixed> */
    private function format(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'account' => $user->account,
            'is_active' => $user->is_active,
            'is_super_admin' => $user->is_super_admin,
            'email_verified_at' => $user->email_verified_at,
            'two_factor_enabled' => $user->hasTwoFactor(),
            'workspaces_count' => (int) ($user->workspaces_count ?? $user->workspaceMemberships()->count()),
            'last_login_at' => $user->last_login_at,
            'created_at' => $user->created_at,
        ];
    }
}
