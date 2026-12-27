<?php

namespace App\Listeners;

use Illuminate\Auth\Events\Registered;
use Illuminate\Contracts\Auth\MustVerifyEmail;

/**
 * Seul point d'envoi de l'e-mail de verification a l'inscription.
 * Le listener est synchrone : la notification est elle-meme mise en file d'attente.
 */
class SendEmailVerificationNotification
{
    public function handle(Registered $event): void
    {
        if ($event->user instanceof MustVerifyEmail && !$event->user->hasVerifiedEmail()) {
            $event->user->sendEmailVerificationNotification();
        }
    }
}
