<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

class MemberController extends Controller
{
    /**
     * List workspace members.
     */
    public function index(Request $request, Workspace $workspace): JsonResponse
    {
        $members = $workspace->members()
            ->where('status', 'active')
            ->with(['user', 'role'])
            ->get()
            ->map(fn($m) => [
                'id' => $m->id,
                'user' => $m->user->only(['id', 'name', 'email', 'avatar', 'locale', 'timezone']),
                'role' => $m->role?->only(['id', 'name', 'description']),
                'status' => $m->status,
                'joined_at' => $m->joined_at,
            ]);

        return response()->json([
            'members' => $members,
        ]);
    }

    /**
     * Add a member to workspace.
     */
    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();

        // Check if user has permission to manage users
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_users')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage workspace members.',
                ]
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'user_id' => ['required_without:email', 'uuid', 'exists:users,id'],
            'email' => ['required_without:user_id', 'email'],
            'role_id' => ['required', 'uuid', 'exists:roles,id'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        // Check if role is workspace-scoped or global
        $role = Role::findOrFail($request->role_id);
        if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_ROLE',
                    'message' => 'The selected role does not belong to this workspace.',
                ]
            ], 400);
        }

        if (!$membership->outranks($role)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot assign a role higher than your own.');
        }

        // Find or create user
        if ($request->user_id) {
            $targetUser = User::findOrFail($request->user_id);
        } else {
            $targetUser = User::where('email', $request->email)->first();

            if (!$targetUser) {
                // Create pending user - they will be invited
                return response()->json([
                    'error' => [
                        'code' => 'USER_NOT_FOUND',
                        'message' => 'User not found. Please use the invitation system instead.',
                    ]
                ], 404);
            }
        }

        // Check if already a member
        $existingMember = WorkspaceMember::where('workspace_id', $workspace->id)
            ->where('user_id', $targetUser->id)
            ->first();

        if ($existingMember) {
            return response()->json([
                'error' => [
                    'code' => 'ALREADY_MEMBER',
                    'message' => 'User is already a member of this workspace.',
                ]
            ], 400);
        }

        // Add member
        $member = WorkspaceMember::create([
            'workspace_id' => $workspace->id,
            'user_id' => $targetUser->id,
            'role_id' => $request->role_id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $member->load(['user', 'role']);

        return response()->json([
            'message' => 'Member added successfully.',
            'member' => [
                'id' => $member->id,
                'user' => $member->user->only(['id', 'name', 'email', 'avatar']),
                'role' => $member->role->only(['id', 'name', 'description']),
                'status' => $member->status,
                'joined_at' => $member->joined_at,
            ],
        ], 201);
    }

    /**
     * Show member details.
     */
    public function show(Request $request, Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        if ($member->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Member not found.',
                ]
            ], 404);
        }

        $member->load(['user', 'role']);

        return response()->json([
            'member' => [
                'id' => $member->id,
                'user' => $member->user->only(['id', 'name', 'email', 'avatar', 'locale', 'timezone']),
                'role' => $member->role->only(['id', 'name', 'description']),
                'status' => $member->status,
                'joined_at' => $member->joined_at,
            ],
        ]);
    }

    /**
     * Update member (role, status).
     */
    public function update(Request $request, Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        $user = $request->user();

        // Check permissions
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_users')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage workspace members.',
                ]
            ], 403);
        }

        if ($member->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Member not found.',
                ]
            ], 404);
        }

        if (!$membership->outranks($member->role)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot modify a member whose role is higher than your own.');
        }

        // Prevent removing owner role from owner
        if ($member->user_id === $workspace->owner_id) {
            return response()->json([
                'error' => [
                    'code' => 'CANNOT_MODIFY_OWNER',
                    'message' => 'Cannot modify workspace owner.',
                ]
            ], 400);
        }

        $validator = Validator::make($request->all(), [
            'role_id' => ['sometimes', 'uuid', 'exists:roles,id'],
            'status' => ['sometimes', 'string', 'in:active,inactive'],
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors()->toArray());
        }

        if ($request->has('role_id')) {
            $role = Role::findOrFail($request->role_id);
            if ($role->workspace_id && $role->workspace_id !== $workspace->id) {
                return response()->json([
                    'error' => [
                        'code' => 'INVALID_ROLE',
                        'message' => 'The selected role does not belong to this workspace.',
                    ]
                ], 400);
            }

            if (!$membership->outranks($role)) {
                throw new ApiException(403, 'ACCESS_DENIED', 'You cannot assign a role higher than your own.');
            }

            $member->role_id = $request->role_id;
        }

        if ($request->has('status')) {
            $member->status = $request->status;
        }

        $member->save();
        $member->load(['user', 'role']);

        return response()->json([
            'message' => 'Member updated successfully.',
            'member' => [
                'id' => $member->id,
                'user' => $member->user->only(['id', 'name', 'email', 'avatar']),
                'role' => $member->role->only(['id', 'name', 'description']),
                'status' => $member->status,
                'joined_at' => $member->joined_at,
            ],
        ]);
    }

    /**
     * Remove member from workspace.
     */
    public function destroy(Request $request, Workspace $workspace, WorkspaceMember $member): JsonResponse
    {
        $user = $request->user();

        // Check permissions
        $membership = $user->workspaceMemberships()
            ->where('workspace_id', $workspace->id)
            ->where('status', 'active')
            ->with('role')
            ->first();

        if (!$membership || !$membership->role->hasPermissionTo('manage_users')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to manage workspace members.',
                ]
            ], 403);
        }

        if ($member->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Member not found.',
                ]
            ], 404);
        }

        if (!$membership->outranks($member->role)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot modify a member whose role is higher than your own.');
        }

        // Prevent removing owner
        if ($member->user_id === $workspace->owner_id) {
            return response()->json([
                'error' => [
                    'code' => 'CANNOT_REMOVE_OWNER',
                    'message' => 'Cannot remove workspace owner.',
                ]
            ], 400);
        }

        $member->delete();

        return response()->json([
            'message' => 'Member removed successfully.',
        ]);
    }
}