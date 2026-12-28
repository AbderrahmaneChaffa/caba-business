<?php

namespace App\Console\Commands;

use App\Models\Workspace;
use App\Services\DailyAlerts;
use Illuminate\Console\Command;

class DailyNotifications extends Command
{
    protected $signature = 'notifications:daily';

    protected $description = 'Signale les retards et les stocks bas de chaque espace, une fois par jour a partir de 8 h';

    public function handle(DailyAlerts $alerts): int
    {
        Workspace::with('currentSubscription')->whereIn('status', ['trial', 'active'])
            ->lazyById(100)->each(fn (Workspace $workspace) => rescue(fn () => $alerts->run($workspace)));

        return self::SUCCESS;
    }
}
