<?php

namespace App\Notifications;

use App\Models\WorkspaceInvitation as Invitation;
use App\Notifications\Concerns\RetriesDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Lang;

class WorkspaceInvitation extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    /** Invitation annulee avant l'envoi : rien a envoyer. */
    public bool $deleteWhenMissingModels = true;

    public function __construct(public readonly Invitation $invitation)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $this->invitation->loadMissing(['workspace', 'role', 'invitedBy']);
        $workspace = $this->invitation->workspace->name;
        $role = $this->invitation->role->name;

        return (new MailMessage)
            ->subject(__('mail.invitation.subject', ['workspace' => $workspace]))
            ->greeting(__('mail.invitation.greeting'))
            ->line(__('mail.invitation.intro', [
                'name' => $this->invitation->invitedBy->name,
                'workspace' => $workspace,
                'role' => Lang::has("workspace.roles.{$role}") ? __("workspace.roles.{$role}") : $role,
            ]))
            ->action(__('mail.invitation.action'), rtrim(config('app.frontend_url'), '/') . '/invite/' . $this->invitation->token)
            ->line(__('mail.invitation.expires', ['date' => $this->invitation->expires_at->format('d/m/Y')]))
            ->line(__('mail.invitation.ignore'));
    }
}
