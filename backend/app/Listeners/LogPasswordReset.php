<?php

namespace App\Listeners;

use App\Models\PlatformLog;
use Illuminate\Auth\Events\PasswordReset;

class LogPasswordReset
{
    public function handle(PasswordReset $event): void
    {
        PlatformLog::record(PlatformLog::SECURITY, 'password_reset', $event->user, by: $event->user);
    }
}
