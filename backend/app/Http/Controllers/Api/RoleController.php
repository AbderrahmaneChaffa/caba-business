<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Models\WorkspaceMember;
use App\Services\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Roles communs a tous les espaces (non modifiables) et roles propres a l'espace.
 * Les permissions sont verifiees par les routes.
 */
class RoleController extends Controller
{
    /** Un role de l'espace ne peut pas se faire passer pour un role commun. */
    private const RESERVED = ['owner', 'admin', 'manager', 'accountant', 'staff', 'superadmin'];

    public function __construct(private readonly TeamService $team)
    {
    }

    public function index(Request $request, Workspace $workspace): JsonResponse
    {
        $actor = $request->user()->currentWorkspaceMembership;
        $people = $workspace->members()->toBase()->selectRaw('role_id, count(*) as total')->groupBy('role_id')->pluck('total', 'role_id');

        $roles = Role::with('permissions')
            ->where(fn ($query) => $query->where('workspace_id', $workspace->id)->orWhereNull('workspace_id'))
            ->orderByRaw('workspace_id is not null')->orderByDesc('level')->orderBy('name')
            ->get()
            ->map(fn (Role $role) => [
                ...$this->format($role),
                'members_count' => (int) ($people[$role->id] ?? 0),
                'can_assign' => $this->team->canAssign($actor, $role),
            ]);

        return response()->json(['roles' => $roles]);
    }

    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $this->validated($request, $workspace);
        $this->ensureWithinOwnRights($request);

        $role = DB::transaction(function () use ($workspace, $data) {
            // query()->create : le create() de Spatie refuse un nom deja pris dans un autre workspace
            $role = Role::query()->create([
                'workspace_id' => $workspace->id,
                'name' => $data['name'],
                'guard_name' => 'web',
                'description' => $data['description'] ?? null,
                'level' => $data['level'] ?? 10,
                'is_system' => false,
                'is_default' => false,
            ]);
            $role->permissions()->sync($data['permissions'] ?? []);
            AuditLog::record($role, 'created', [], ['name' => $role->name, 'permissions' => $this->names($role)]);

            return $role;
        });

        return response()->json(['message' => 'Role created successfully.', 'role' => $this->format($role)], 201);
    }

    public function show(Workspace $workspace, Role $role): JsonResponse
    {
        $this->ensureVisible($workspace, $role);

        return response()->json(['role' => [
            ...$this->format($role),
            'permissions' => $role->permissions->map(fn (Permission $permission) => $permission->only(['id', 'name', 'group', 'description'])),
        ]]);
    }

    public function update(Request $request, Workspace $workspace, Role $role): JsonResponse
    {
        $this->ensureVisible($workspace, $role);
        $this->ensureOwn($role, 'CANNOT_MODIFY_SYSTEM_ROLE', 'Cannot modify system roles.');
        $data = $this->validated($request, $workspace, $role);
        $this->ensureWithinOwnRights($request, $role);

        DB::transaction(function () use ($role, $data) {
            $before = [...$role->only(['name', 'description', 'level']), 'permissions' => $this->names($role)];
            $role->update(collect($data)->only(['name', 'description', 'level'])->all());
            if (isset($data['permissions'])) {
                $role->permissions()->sync($data['permissions']);
                $role->unsetRelation('permissions');
            }
            $after = [...$role->only(['name', 'description', 'level']), 'permissions' => $this->names($role)];
            $changed = array_filter($after, fn ($value, string $key) => $value !== $before[$key], ARRAY_FILTER_USE_BOTH);
            AuditLog::record($role, 'updated', array_intersect_key($before, $changed), $changed);
        });

        return response()->json(['message' => 'Role updated successfully.', 'role' => $this->format($role)]);
    }

    public function destroy(Request $request, Workspace $workspace, Role $role): JsonResponse
    {
        $this->ensureVisible($workspace, $role);
        $this->ensureOwn($role, 'CANNOT_DELETE_SYSTEM_ROLE', 'Cannot delete system roles.');
        $this->ensureWithinOwnRights($request, $role);

        if (WorkspaceMember::where('role_id', $role->id)->exists() || WorkspaceInvitation::where('role_id', $role->id)->where('status', 'pending')->exists()) {
            throw new ApiException(400, 'ROLE_IN_USE', 'Cannot delete role that is assigned to members.');
        }

        DB::transaction(function () use ($role) {
            AuditLog::record($role, 'deleted', ['name' => $role->name, 'permissions' => $this->names($role)], []);
            // Une invitation terminee garde sa trace dans le journal ; elle ne doit pas retenir le role
            WorkspaceInvitation::where('role_id', $role->id)->delete();
            $role->delete();
        });

        return response()->json(['message' => 'Role deleted successfully.']);
    }

    /** Permissions attribuables, par domaine. */
    public function permissions(Workspace $workspace): JsonResponse
    {
        $permissions = Permission::where('guard_name', 'web')->orderBy('group')->orderBy('name')->get()
            ->groupBy('group')
            ->map(fn ($group) => $group->map(fn (Permission $permission) => $permission->only(['id', 'name', 'description'])));

        return response()->json(['permissions' => $permissions]);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, Workspace $workspace, ?Role $role = null): array
    {
        return $request->validate([
            'name' => [
                $role ? 'sometimes' : 'required', 'string', 'max:100',
                Rule::notIn(self::RESERVED),
                Rule::unique('roles', 'name')->where('workspace_id', $workspace->id)->ignore($role?->id),
            ],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['uuid', 'exists:permissions,id'],
            'level' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ]);
    }

    private function ensureVisible(Workspace $workspace, Role $role): void
    {
        if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
            throw new ApiException(404, 'NOT_FOUND', 'Role not found.');
        }
    }

    /** Un role commun est partage par tous les espaces. */
    private function ensureOwn(Role $role, string $code, string $message): void
    {
        if ($role->is_system || !$role->workspace_id) {
            throw new ApiException(400, $code, $message);
        }
    }

    /**
     * Nul ne peut accorder plus de droits qu'il n'en a, sinon « manage_roles » suffirait
     * pour se fabriquer un role de proprietaire. Ni toucher a un role qui en a davantage.
     */
    private function ensureWithinOwnRights(Request $request, ?Role $target = null): void
    {
        $membership = $request->user()->currentWorkspaceMembership;

        if ((int) $request->input('level', 0) > $membership->role->level || !$membership->outranks($target)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot manage a role higher than your own.');
        }

        $touched = collect($request->input('permissions', []))->concat($target?->permissions->pluck('id') ?? []);
        if ($touched->diff($membership->role->permissions->pluck('id'))->isNotEmpty()) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot grant permissions you do not have.');
        }
    }

    /** @return list<string> */
    private function names(Role $role): array
    {
        return $role->permissions->pluck('name')->sort()->values()->all();
    }

    /** @return array<string, mixed> */
    private function format(Role $role): array
    {
        return [
            ...$role->only(['id', 'name', 'description', 'level', 'is_system', 'is_default', 'workspace_id']),
            'permissions' => $this->names($role),
        ];
    }
}
