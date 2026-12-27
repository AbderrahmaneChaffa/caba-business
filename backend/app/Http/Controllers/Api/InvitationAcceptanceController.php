<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\WorkspaceInvitation;
use App\Services\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Cote de la personne invitee, qui n'est pas encore membre : le lien recu par e-mail fait foi. */
class InvitationAcceptanceController extends Controller
{
    /** Ce qu'il faut savoir avant d'accepter. Public : la personne n'a peut-etre pas de compte. */
    public function show(string $token): JsonResponse
    {
        $invitation = $this->find($token);

        return response()->json(['data' => [
            'email' => $invitation->email,
            'workspace' => $invitation->workspace->name,
            'role' => $invitation->role->name,
            'invited_by' => $invitation->invitedBy->name,
            'expires_at' => $invitation->expires_at,
            'has_account' => User::where('email', $invitation->email)->exists(),
        ]]);
    }

    public function accept(Request $request, string $token, TeamService $team): JsonResponse
    {
        $invitation = $this->find($token);
        $team->accept($invitation, $request->user());

        return response()->json(['data' => ['workspace_id' => $invitation->workspace_id]]);
    }

    private function find(string $token): WorkspaceInvitation
    {
        return WorkspaceInvitation::usable()->with(['workspace', 'role', 'invitedBy'])->where('token', $token)->first()
            ?? throw new ApiException(410, 'INVITATION_INVALID', 'This invitation is no longer valid.');
    }
}
