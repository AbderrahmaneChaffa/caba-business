<?php

namespace App\Console;

use App\Models\IdempotencyKey;
use App\Models\Notice;
use App\Services\PlatformHealth;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     */
    protected function schedule(Schedule $schedule): void
    {
        // Preuve de vie lue par le healthcheck Docker du service scheduler
        $schedule->call(function (): void {
            touch('/tmp/schedule-heartbeat');
            PlatformHealth::beat('scheduler');
        })
            ->name('scheduler-heartbeat')
            ->everyMinute();

        $schedule->command('platform:watch')->everyFiveMinutes()->withoutOverlapping();

        $schedule->command('subscriptions:advance')->hourly()->withoutOverlapping();
        $schedule->command('notifications:daily')->hourlyAt(5)->withoutOverlapping();
        $schedule->command('market:orders')->everyFiveMinutes()->withoutOverlapping();
        $schedule->command('model:prune', ['--model' => [IdempotencyKey::class, Notice::class]])->dailyAt('04:00');

        // Les sauvegardes ne dependent pas de l'application : docker/backup/backup.sh
    }

    /**
     * Register the commands for the application.
     */
    protected function commands(): void
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
