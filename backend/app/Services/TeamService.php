<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Role;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Models\WorkspaceMember;
use App\Notifications\WorkspaceInvitation as InvitationMail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

/**
 * Entree dans l'equipe d'un espace. Une personne invitee compte dans la limite de l'offre des l'envoi :
 * sinon elle recevrait un lien inutilisable.
 */
class TeamService
{
    public function __construct(private readonly PlanLimits $limits, private readonly Notifier $notifier)
    {
    }

    /**
     * Role que ce membre peut attribuer : de l'espace ou commun, pas plus eleve que le sien, et sans
     * permission qu'il n'a pas lui-meme.
     */
    public function assignableRole(WorkspaceMember $actor, string $roleId): Role
    {
        $role = Role::with('permissions')->findOrFail($roleId);

        if ($role->workspace_id && $role->workspace_id !== $actor->workspace_id) {
            throw new ApiException(400, 'INVALID_ROLE', 'The selected role does not belong to this workspace.');
        }
        if (!$this->canAssign($actor, $role)) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You cannot assign a role higher than your own.');
        }

        return $role;
    }

    public function canAssign(WorkspaceMember $actor, Role $role): bool
    {
        // Le proprietaire est unique : ce role ne se donne pas, meme par lui
        return $role->name !== 'owner'
            && $actor->outranks($role)
            && $role->permissions->pluck('id')->diff($actor->role->permissions->pluck('id'))->isEmpty();
    }

    public function invite(Workspace $workspace, WorkspaceMember $actor, string $email, string $roleId): WorkspaceInvitation
    {
        $role = $this->assignableRole($actor, $roleId);

        $invitation = DB::transaction(function () use ($workspace, $actor, $email, $role) {
            // Verrouille l'espace : la suite est lue sans invitation concurrente
            $this->limits->lock($workspace->id);
            $pending = $workspace->invitations()->where('status', 'pending')->whereRaw('lower(email) = ?', [$email])->first();

            if ($pending && !$pending->isExpired()) {
                throw new ApiException(400, 'INVITATION_EXISTS', 'An invitation for this email already exists.');
            }
            if ($workspace->members()->whereRelation('user', 'email', $email)->exists()) {
                throw new ApiException(400, 'ALREADY_MEMBER', 'This user is already a member of the workspace.');
            }
            $pending?->delete();
            $this->limits->ensureSeat($workspace->id);

            return $workspace->invitations()->create(['email' => $email, 'role_id' => $role->id, 'invited_by' => $actor->user_id]);
        });
        $this->send($invitation);

        return $invitation;
    }

    /** Nouveau lien et nouveau delai : l'ancien lien ne fonctionne plus. */
    public function resend(WorkspaceInvitation $invitation): void
    {
        DB::transaction(function () use ($invitation) {
            $this->limits->lock($invitation->workspace_id);
            if ($invitation->isExpired()) {
                $this->limits->ensureSeat($invitation->workspace_id);
            }
            $invitation->update(['token' => Str::random(64), 'expires_at' => now()->addDays(WorkspaceInvitation::VALID_DAYS)]);
        });
        $this->send($invitation);
    }

    /**
     * Le lien n'est envoye qu'a l'adresse invitee : l'ouvrir prouve qu'elle appartient a cette personne,
     * comme le lien de confirmation d'une inscription.
     */
    public function accept(WorkspaceInvitation $invitation, User $user): void
    {
        DB::transaction(function () use ($invitation, $user) {
            $this->limits->lock($invitation->workspace_id);

            if (Str::lower($user->email) !== Str::lower($invitation->email)) {
                throw new ApiException(403, 'INVITATION_OTHER_EMAIL', 'This invitation was sent to another email address.');
            }
            if ($invitation->workspace->members()->where('user_id', $user->id)->exists()) {
                throw new ApiException(400, 'ALREADY_MEMBER', 'This user is already a member of the workspace.');
            }
            $this->limits->ensureSeat($invitation->workspace_id, $invitation);

            if (!$invitation->accept($user)) {
                throw new ApiException(410, 'INVITATION_INVALID', 'This invitation is no longer valid.');
            }
            if (!$user->hasVerifiedEmail()) {
                $user->markEmailAsVerified();
            }
            $user->becomeMerchant();
            $this->notifier->tell($invitation->workspace_id, 'member_joined', ['name' => $user->name, 'role' => $invitation->role->name], except: $user->id);
        });
    }

    private function send(WorkspaceInvitation $invitation): void
    {
        $locale = User::where('email', $invitation->email)->value('locale') ?? $invitation->workspace->default_locale;

        Notification::route('mail', $invitation->email)->notify((new InvitationMail($invitation))->locale($locale));
    }
}
