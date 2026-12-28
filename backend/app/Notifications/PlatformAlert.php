<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Envoyee sans file d'attente a la personne qui exploite la plateforme (ALERT_EMAIL). */
class PlatformAlert extends Notification
{
    /** @param  list<string>  $problems  voir PlatformHealth::problems() */
    public function __construct(public readonly array $problems)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $message = (new MailMessage)->error()
            ->subject(__('mail.alert.subject'))
            ->greeting(__('mail.alert.greeting'))
            ->line(__('mail.alert.intro'));

        foreach ($this->problems as $problem) {
            $message->line('• ' . __("mail.alert.{$problem}"));
        }

        return $message
            ->action(__('mail.alert.action'), rtrim(config('app.frontend_url'), '/') . '/admin/system')
            ->line(__('mail.alert.reminder'));
    }
}
