<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Services\PlanLimits;
use App\Services\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Les permissions sont verifiees par les routes ; ici, ce qu'un membre peut faire a un autre. */
class MemberController extends Controller
{
    public function __construct(private readonly TeamService $team, private readonly PlanLimits $limits)
    {
    }

    /**
     * Equipe de l'espace. Les acces suspendus ne sont montres qu'a ceux qui peuvent les retablir.
     */
    public function index(Request $request, Workspace $workspace): JsonResponse
    {
        $actor = $this->actor($request);
        $canManage = $actor->role->hasPermissionTo('manage_users');

        $members = $workspace->members()
            ->when(!$canManage, fn ($query) => $query->where('status', 'active'))
            ->with(['user', 'role'])
            ->get()
            ->sortBy(fn (WorkspaceMember $member) => [-$member->role->level, $member->user->name])
            ->map(fn (WorkspaceMember $member) => [
                ...$this->format($member),
                'is_owner' => $member->user_id === $workspace->owner_id,
                'can_manage' => $canManage && $this->refusal($actor, $member, $workspace) === null,
            ])
            ->values();

        return response()->json(['members' => $members, 'seats' => $this->limits->seats($workspace)]);
    }

    /**
     * Ajoute une personne qui a deja un compte. L'application passe par une invitation.
     */
    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'user_id' => ['required_without:email', 'uuid', 'exists:users,id'],
            'email' => ['required_without:user_id', 'email'],
            'role_id' => ['required', 'uuid', 'exists:roles,id'],
        ]);
        $role = $this->team->assignableRole($this->actor($request), $data['role_id']);

        $user = isset($data['user_id']) ? User::find($data['user_id']) : User::where('email', $data['email'])->first();
        if (!$user) {
            throw new ApiException(404, 'USER_NOT_FOUND', 'User not found. Please use the invitation system instead.');
        }

        $member = DB::transaction(function () use ($workspace, $user, $role) {
            $this->limits->lock($workspace->id);
            if ($workspace->members()->where('user_id', $user->id)->exists()) {
                throw new ApiException(400, 'ALREADY_MEMBER', 'User is already a member of this workspace.');
            }
            $this->limits->ensureSeat($workspace->id);

            return $workspace->members()->create(['user_id' => $user->id, 'role_id' => $role->id, 'status' => 'active', 'joined_at' => now()]);
        });

        return response()->json(['message' => 'Member added successfully.', 'member' => $this->format($member)], 201);
    }

    public function show(Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        $this->ensureInWorkspace($workspace, $member);

        return response()->json(['member' => $this->format($member)]);
    }

    /** Changement de role, suspension ou retablissement de l'acces. */
    public function update(Request $request, Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        $actor = $this->actor($request);
        $this->ensureInWorkspace($workspace, $member);
        $this->ensureManageable($actor, $member, $workspace, 'CANNOT_MODIFY_OWNER');

        $data = $request->validate([
            'role_id' => ['sometimes', 'uuid', 'exists:roles,id'],
            'status' => ['sometimes', 'string', 'in:active,inactive'],
        ]);
        if (isset($data['role_id'])) {
            $this->team->assignableRole($actor, $data['role_id']);
        }

        DB::transaction(function () use ($workspace, $member, $data) {
            if (($data['status'] ?? null) === 'active' && $member->status !== 'active') {
                $this->limits->ensureSeat($workspace->id);
            }
            $member->update($data);
        });

        return response()->json(['message' => 'Member updated successfully.', 'member' => $this->format($member->refresh())]);
    }

    /** L'acces disparait ; ce que la personne a saisi reste, a son nom. */
    public function destroy(Request $request, Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        $this->ensureInWorkspace($workspace, $member);
        $this->ensureManageable($this->actor($request), $member, $workspace, 'CANNOT_REMOVE_OWNER');
        $member->delete();

        return response()->json(['message' => 'Member removed successfully.']);
    }

    private function actor(Request $request): WorkspaceMember
    {
        return $request->user()->currentWorkspaceMembership;
    }

    private function ensureInWorkspace(Workspace $workspace, WorkspaceMember $member): void
    {
        if ($member->workspace_id !== $workspace->id) {
            throw new ApiException(404, 'NOT_FOUND', 'Member not found.');
        }
    }

    private function ensureManageable(WorkspaceMember $actor, WorkspaceMember $member, Workspace $workspace, string $ownerCode): void
    {
        throw_if(
            $refusal = $this->refusal($actor, $member, $workspace),
            fn () => match ($refusal) {
                'owner' => new ApiException(400, $ownerCode, 'The workspace owner cannot be modified or removed.'),
                'self' => new ApiException(400, 'CANNOT_MODIFY_SELF', 'You cannot change your own role or access.'),
                'rank' => new ApiException(403, 'ACCESS_DENIED', 'You cannot modify a member whose role is higher than your own.'),
            },
        );
    }

    /** Raison pour laquelle ce membre ne peut pas etre modifie, ou null. */
    private function refusal(WorkspaceMember $actor, WorkspaceMember $member, Workspace $workspace): ?string
    {
        return match (true) {
            !$actor->outranks($member->role) => 'rank',
            $member->user_id === $workspace->owner_id => 'owner',
            $member->is($actor) => 'self',
            default => null,
        };
    }

    /** @return array<string, mixed> */
    private function format(WorkspaceMember $member): array
    {
        $member->loadMissing(['user', 'role']);

        return [
            'id' => $member->id,
            'user' => $member->user->only(['id', 'name', 'email', 'avatar', 'locale', 'timezone']),
            'role' => $member->role?->only(['id', 'name', 'description']),
            'status' => $member->status,
            'joined_at' => $member->joined_at,
        ];
    }
}
