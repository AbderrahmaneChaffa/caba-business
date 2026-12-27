<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Models\Role;
use App\Models\Permission;
use App\Models\WorkspaceMember;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class RoleController extends Controller
{
    /**
     * List roles for workspace.
     */
    public function index(Request $request, Workspace $workspace): JsonResponse
    {
        $roles = Role::where(function ($q) use ($workspace) {
                $q->where('workspace_id', $workspace->id)
                  ->orWhereNull('workspace_id');
            })
            ->where('is_system', false) // Exclude system roles from list
            ->with('permissions')
            ->get()
            ->map(fn($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'description' => $r->description,
                'level' => $r->level,
                'is_system' => $r->is_system,
                'is_default' => $r->is_default,
                'workspace_id' => $r->workspace_id,
                'permissions' => $r->permissions->pluck('name'),
            ]);

        return response()->json([
            'roles' => $roles,
        ]);
    }

    /**
     * Create a custom role.
     */
    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        // Check permissions
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_roles')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage roles.',
                ]
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:100', 'unique:roles,name,NULL,id,workspace_id,' . $workspace->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['uuid', 'exists:permissions,id'],
            'level' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        $this->ensureWithinOwnRights($membership, $request);

        // query()->create : le create() de Spatie refuse un nom deja pris dans un autre workspace
        $role = Role::query()->create([
            'workspace_id' => $workspace->id,
            'name' => $request->name,
            'guard_name' => 'web',
            'description' => $request->description,
            'level' => (int) $request->input('level', 10),
            'is_system' => false,
            'is_default' => false,
        ]);

        // Assign permissions
        if ($request->has('permissions')) {
            $role->permissions()->sync($request->permissions);
        }

        $role->load('permissions');

        return response()->json([
            'message' => 'Role created successfully.',
            'role' => [
                'id' => $role->id,
                'name' => $role->name,
                'description' => $role->description,
                'level' => $role->level,
                'is_system' => $role->is_system,
                'is_default' => $role->is_default,
                'workspace_id' => $role->workspace_id,
                'permissions' => $role->permissions->pluck('name'),
            ],
        ], 201);
    }

    /**
     * Show role details.
     */
    public function show(Request $request, Workspace $workspace, Role $role): JsonResponse
    {
        if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Role not found.',
                ]
            ], 404);
        }

        $role->load('permissions');

        return response()->json([
            'role' => [
                'id' => $role->id,
                'name' => $role->name,
                'description' => $role->description,
                'level' => $role->level,
                'is_system' => $role->is_system,
                'is_default' => $role->is_default,
                'workspace_id' => $role->workspace_id,
                'permissions' => $role->permissions->map(fn($p) => [
                    'id' => $p->id,
                    'name' => $p->name,
                    'group' => $p->group,
                    'description' => $p->description,
                ]),
            ],
        ]);
    }

    /**
     * Update role.
     */
    public function update(Request $request, Workspace $workspace, Role $role): JsonResponse
    {
        $user = $request->user();

        // Check permissions
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_roles')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage roles.',
                ]
            ], 403);
        }

        if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Role not found.',
                ]
            ], 404);
        }

        // Un role global est partage par tous les workspaces
        if ($role->is_system || !$role->workspace_id) {
            return response()->json([
                'error' => [
                    'code' => 'CANNOT_MODIFY_SYSTEM_ROLE',
                    'message' => 'Cannot modify system roles.',
                ]
            ], 400);
        }

        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'string', 'max:100', 'unique:roles,name,' . $role->id . ',id,workspace_id,' . $workspace->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['uuid', 'exists:permissions,id'],
            'level' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        $this->ensureWithinOwnRights($membership, $request, $role);

        $role->update($request->only(['name', 'description', 'level']));

        if ($request->has('permissions')) {
            $role->permissions()->sync($request->permissions);
        }

        $role->load('permissions');

        return response()->json([
            'message' => 'Role updated successfully.',
            'role' => [
                'id' => $role->id,
                'name' => $role->name,
                'description' => $role->description,
                'level' => $role->level,
                'is_system' => $role->is_system,
                'is_default' => $role->is_default,
                'workspace_id' => $role->workspace_id,
                'permissions' => $role->permissions->pluck('name'),
            ],
        ]);
    }

    /**
     * Delete role.
     */
    public function destroy(Request $request, Workspace $workspace, Role $role): JsonResponse
    {
        $user = $request->user();

        // Check permissions
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_roles')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage roles.',
                ]
            ], 403);
        }

        if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Role not found.',
                ]
            ], 404);
        }

        // Un role global est partage par tous les workspaces
        if ($role->is_system || !$role->workspace_id) {
            return response()->json([
                'error' => [
                    'code' => 'CANNOT_DELETE_SYSTEM_ROLE',
                    'message' => 'Cannot delete system roles.',
                ]
            ], 400);
        }

        // Check if role is assigned to any member
        $hasMembers = \App\Models\WorkspaceMember::where('role_id', $role->id)->exists();

        if ($hasMembers) {
            return response()->json([
                'error' => [
                    'code' => 'ROLE_IN_USE',
                    'message' => 'Cannot delete role that is assigned to members.',
                ]
            ], 400);
        }

        $role->delete();

        return response()->json([
            'message' => 'Role deleted successfully.',
        ]);
    }

    /**
     * List all permissions grouped by category.
     */
    public function permissions(Request $request, Workspace $workspace): JsonResponse
    {
        $permissions = Permission::where('guard_name', 'web')
            ->orderBy('group')
            ->orderBy('name')
            ->get()
            ->groupBy('group')
            ->map(fn($group) => $group->map(fn($p) => [
                'id' => $p->id,
                'name' => $p->name,
                'description' => $p->description,
            ]));

        return response()->json([
            'permissions' => $permissions,
        ]);
    }

    /**
     * Nul ne peut accorder plus de droits qu'il n'en a, sinon « manage_roles » suffirait
     * pour se fabriquer un role de proprietaire.
     */
    private function ensureWithinOwnRights(WorkspaceMember $membership, Request $request, ?Role $target = null): void
    {
        if ((int) $request->input('level', 0) > $membership->role->level || !$membership->outranks($target)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot manage a role higher than your own.');
        }

        $own = $membership->role->permissions->pluck('id');

        if (collect($request->input('permissions', []))->diff($own)->isNotEmpty()) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot grant permissions you do not have.');
        }
    }
}
