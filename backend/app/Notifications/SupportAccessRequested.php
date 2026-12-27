<?php

namespace App\Notifications;

use App\Models\SupportAccess;
use App\Notifications\Concerns\RetriesDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Le proprietaire decide depuis ses parametres : aucun lien de cet e-mail n'accorde l'acces a lui seul. */
class SupportAccessRequested extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    public function __construct(public readonly SupportAccess $access)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $workspace = $this->access->workspace->name;

        return (new MailMessage)
            ->subject(__('mail.support.subject', ['workspace' => $workspace]))
            ->greeting(__('mail.support.greeting'))
            ->line(__('mail.support.intro', ['workspace' => $workspace]))
            ->line(__('mail.support.reason', ['reason' => $this->access->reason]))
            ->line(__('mail.support.limits', ['hours' => SupportAccess::HOURS]))
            ->action(__('mail.support.action'), rtrim(config('app.frontend_url'), '/') . '/settings')
            ->line(__('mail.support.ignore'));
    }
}
