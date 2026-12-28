<?php

namespace App\Notifications\Concerns;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;

/** Un acheteur connait Caba Market, pas l'application des commercants : ses e-mails en portent le nom et les adresses. */
trait SpeaksForMarket
{
    private function marketMail(): MailMessage
    {
        $mail = (new MailMessage)->from(config('mail.from.address'), 'Caba Market');
        $mail->viewData = ['brand' => 'Caba Market'];

        return $mail;
    }

    private function mailTo(object $notifiable): MailMessage
    {
        return $this->isCustomer($notifiable) ? $this->marketMail() : new MailMessage;
    }

    /** Debut des adresses des pages de compte. */
    private function accountUrl(object $notifiable): string
    {
        return rtrim(config('app.frontend_url'), '/') . ($this->isCustomer($notifiable) ? '/market' : '');
    }

    private function isCustomer(object $notifiable): bool
    {
        return $notifiable instanceof User && $notifiable->isCustomer();
    }
}
