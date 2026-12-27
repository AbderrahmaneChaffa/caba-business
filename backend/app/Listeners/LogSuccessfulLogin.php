<?php

namespace App\Listeners;

use App\Models\PlatformLog;
use Illuminate\Auth\Events\Login;

class LogSuccessfulLogin
{
    public function handle(Login $event): void
    {
        PlatformLog::record(PlatformLog::SECURITY, 'login', $event->user, by: $event->user);
    }
}
