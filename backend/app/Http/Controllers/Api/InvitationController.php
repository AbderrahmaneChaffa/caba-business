<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Models\WorkspaceMember;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Notification;
use App\Notifications\WorkspaceInvitation as WorkspaceInvitationNotification;

class InvitationController extends Controller
{
    /**
     * Create an invitation.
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

        if (!$membership || !$membership->role->hasPermissionTo('manage_users')) {
            return response()->json([
                'error' => [
                    'code' => 'ACCESS_DENIED',
                    'message' => 'You do not have permission to invite members.',
                ]
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email'],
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

        // Check if user already exists and is a member
        $existingUser = User::where('email', $request->email)->first();
        if ($existingUser) {
            $existingMember = WorkspaceInvitation::where('workspace_id', $workspace->id)
                ->where('email', $request->email)
                ->where('status', 'pending')
                ->first();

            if ($existingMember) {
                return response()->json([
                    'error' => [
                        'code' => 'INVITATION_EXISTS',
                        'message' => 'An invitation for this email already exists.',
                    ]
                ], 400);
            }

            $existingMember = WorkspaceMember::where('workspace_id', $workspace->id)
                ->where('user_id', $existingUser->id)
                ->first();

            if ($existingMember) {
                return response()->json([
                    'error' => [
                        'code' => 'ALREADY_MEMBER',
                        'message' => 'This user is already a member of the workspace.',
                    ]
                ], 400);
            }
        }

        // Create invitation
        $invitation = WorkspaceInvitation::create([
            'workspace_id' => $workspace->id,
            'email' => $request->email,
            'role_id' => $request->role_id,
            'invited_by' => $user->id,
        ]);

        $invitation->load(['role', 'invitedBy']);

        // Send invitation email
        Notification::route('mail', $request->email)->notify(new WorkspaceInvitationNotification($invitation));

        return response()->json([
            'message' => 'Invitation sent successfully.',
            'invitation' => [
                'id' => $invitation->id,
                'email' => $invitation->email,
                'role' => $invitation->role->only(['id', 'name']),
                'invited_by' => $invitation->invitedBy->only(['id', 'name']),
                'status' => $invitation->status,
                'expires_at' => $invitation->expires_at,
                'created_at' => $invitation->created_at,
            ],
        ], 201);
    }

    /**
     * Delete/cancel an invitation.
     */
    public function destroy(Request $request, Workspace $workspace, WorkspaceInvitation $invitation): JsonResponse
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
                    'message' => 'You do not have permission to manage invitations.',
                ]
            ], 403);
        }

        if ($invitation->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Invitation not found.',
                ]
            ], 404);
        }

        if ($invitation->status !== 'pending') {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_STATUS',
                    'message' => 'Can only cancel pending invitations.',
                ]
            ], 400);
        }

        $invitation->delete();

        return response()->json([
            'message' => 'Invitation cancelled successfully.',
        ]);
    }

    /**
     * Resend invitation.
     */
    public function resend(Request $request, Workspace $workspace, WorkspaceInvitation $invitation): JsonResponse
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
                    'message' => 'You do not have permission to manage invitations.',
                ]
            ], 403);
        }

        if ($invitation->workspace_id !== $workspace->id) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Invitation not found.',
                ]
            ], 404);
        }

        if ($invitation->status !== 'pending') {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_STATUS',
                    'message' => 'Can only resend pending invitations.',
                ]
            ], 400);
        }

        // Update expiration
        $invitation->update([
            'expires_at' => now()->addDays(7),
        ]);

        // Send invitation email
        Notification::route('mail', $invitation->email)->notify(new WorkspaceInvitationNotification($invitation));

        return response()->json([
            'message' => 'Invitation resent successfully.',
            'invitation' => [
                'id' => $invitation->id,
                'email' => $invitation->email,
                'status' => $invitation->status,
                'expires_at' => $invitation->expires_at,
            ],
        ]);
    }
}