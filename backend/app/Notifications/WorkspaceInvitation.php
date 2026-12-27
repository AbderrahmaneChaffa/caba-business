<?php

namespace App\Notifications;

use App\Models\WorkspaceInvitation as WorkspaceInvitationModel;
use App\Notifications\Concerns\RetriesDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class WorkspaceInvitation extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    protected $invitation;

    public function __construct(WorkspaceInvitationModel $invitation)
    {
        $this->invitation = $invitation;
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $this->invitation->loadMissing(['workspace', 'role']);
        $acceptUrl = config('app.frontend_url') . '/invite/' . $this->invitation->token;

        return (new MailMessage)
            ->subject('Invitation to join ' . $this->invitation->workspace->name)
            ->line('You have been invited to join the workspace "' . $this->invitation->workspace->name . '" as a ' . $this->invitation->role->name . '.')
            ->action('Accept Invitation', $acceptUrl)
            ->line('This invitation will expire on ' . $this->invitation->expires_at->format('F j, Y') . '.')
            ->line('If you did not expect this invitation, you can safely ignore this email.');
    }
}