<?php

namespace App\Listeners;

use App\Models\PlatformLog;
use Illuminate\Auth\Events\Logout;

class LogSuccessfulLogout
{
    public function handle(Logout $event): void
    {
        PlatformLog::record(PlatformLog::SECURITY, 'logout', $event->user, by: $event->user);
    }
}
