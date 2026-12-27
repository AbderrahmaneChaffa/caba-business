<?php

namespace App\Notifications;

use App\Notifications\Concerns\RetriesDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

class VerifyEmail extends Notification implements ShouldQueue
{
    use Queueable, RetriesDelivery;

    public const EXPIRES_IN_MINUTES = 60;

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject(__('mail.verify.subject'))
            ->greeting(__('mail.greeting', ['name' => $notifiable->name]))
            ->line(__('mail.verify.intro'))
            ->action(__('mail.verify.action'), $this->verificationUrl($notifiable))
            ->line(__('mail.verify.expires', ['minutes' => self::EXPIRES_IN_MINUTES]))
            ->line(__('mail.verify.ignore'));
    }

    /**
     * Page de l'application React, qui transmet la signature a l'API.
     *
     * La signature est relative (sans le nom d'hote) : le worker qui envoie l'e-mail et le
     * navigateur n'atteignent pas l'API par la meme adresse.
     */
    public function verificationUrl(object $notifiable): string
    {
        $signed = URL::temporarySignedRoute(
            'auth.verify-email',
            now()->addMinutes(self::EXPIRES_IN_MINUTES),
            ['id' => $notifiable->getKey(), 'hash' => sha1($notifiable->getEmailForVerification())],
            absolute: false,
        );

        parse_str((string) parse_url($signed, PHP_URL_QUERY), $query);

        return rtrim(config('app.frontend_url'), '/') . '/verify-email?' . http_build_query(['id' => $notifiable->getKey(), ...$query]);
    }
}
