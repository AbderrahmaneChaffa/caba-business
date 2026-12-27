<?php

namespace App\Listeners;

use App\Models\PlatformLog;
use Illuminate\Auth\Events\Failed;

class LogFailedLogin
{
    public function handle(Failed $event): void
    {
        // L'adresse essayee est utile pour reconnaitre une attaque ; le mot de passe n'est jamais note
        PlatformLog::record(PlatformLog::SECURITY, 'login_failed', $event->user, ['email' => mb_substr((string) ($event->credentials['email'] ?? ''), 0, 191)]);
    }
}
