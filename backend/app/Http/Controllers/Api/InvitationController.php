<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Services\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Invitations envoyees par un espace. La permission « manage_users » est verifiee par les routes. */
class InvitationController extends Controller
{
    public function __construct(private readonly TeamService $team)
    {
    }

    /** Celles qui attendent une reponse, y compris dont le delai est passe. */
    public function index(Workspace $workspace): JsonResponse
    {
        $invitations = $workspace->invitations()->where('status', 'pending')->with(['role', 'invitedBy'])->latest()->get();

        return response()->json(['invitations' => $invitations->map($this->format(...))]);
    }

    public function show(Workspace $workspace, WorkspaceInvitation $invitation): JsonResponse
    {
        $this->ensureInWorkspace($workspace, $invitation);

        return response()->json(['invitation' => $this->format($invitation)]);
    }

    public function store(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:191'],
            'role_id' => ['required', 'uuid', 'exists:roles,id'],
        ]);
        $actor = $request->user()->currentWorkspaceMembership;
        $invitation = $this->team->invite($workspace, $actor, Str::lower(trim($data['email'])), $data['role_id']);

        return response()->json(['message' => 'Invitation sent successfully.', 'invitation' => $this->format($invitation)], 201);
    }

    public function destroy(Workspace $workspace, WorkspaceInvitation $invitation): JsonResponse
    {
        $this->ensurePending($workspace, $invitation, 'cancel');
        $invitation->delete();

        return response()->json(['message' => 'Invitation cancelled successfully.']);
    }

    public function resend(Workspace $workspace, WorkspaceInvitation $invitation): JsonResponse
    {
        $this->ensurePending($workspace, $invitation, 'resend');
        $this->team->resend($invitation);

        return response()->json(['message' => 'Invitation resent successfully.', 'invitation' => $this->format($invitation)]);
    }

    private function ensureInWorkspace(Workspace $workspace, WorkspaceInvitation $invitation): void
    {
        if ($invitation->workspace_id !== $workspace->id) {
            throw new ApiException(404, 'NOT_FOUND', 'Invitation not found.');
        }
    }

    private function ensurePending(Workspace $workspace, WorkspaceInvitation $invitation, string $action): void
    {
        $this->ensureInWorkspace($workspace, $invitation);
        if (!$invitation->isPending()) {
            throw new ApiException(400, 'INVALID_STATUS', "Can only {$action} pending invitations.");
        }
    }

    /** Sans le lien : seule la personne invitee le recoit. @return array<string, mixed> */
    private function format(WorkspaceInvitation $invitation): array
    {
        return [
            'id' => $invitation->id,
            'email' => $invitation->email,
            'role' => $invitation->role->only(['id', 'name']),
            'invited_by' => $invitation->invitedBy->only(['id', 'name']),
            'status' => $invitation->status,
            'is_expired' => $invitation->isExpired(),
            'expires_at' => $invitation->expires_at,
            'created_at' => $invitation->created_at,
        ];
    }
}
