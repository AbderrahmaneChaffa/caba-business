<?php

namespace App\Notifications;

use App\Notifications\Concerns\RetriesDelivery;
use App\Notifications\Concerns\SpeaksForMarket;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ResetPassword extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery, SpeaksForMarket;

    public function __construct(public readonly string $token)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = $this->accountUrl($notifiable) . '/reset-password/' . $this->token
            . '?' . http_build_query(['email' => $notifiable->getEmailForPasswordReset()]);

        return $this->mailTo($notifiable)
            ->subject(__('mail.reset.subject'))
            ->greeting(__('mail.greeting', ['name' => $notifiable->name]))
            ->line(__('mail.reset.intro'))
            ->action(__('mail.reset.action'), $url)
            ->line(__('mail.reset.expires', ['minutes' => config('auth.passwords.users.expire')]))
            ->line(__('mail.reset.ignore'));
    }
}
