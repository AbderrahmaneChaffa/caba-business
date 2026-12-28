<?php

namespace App\Console;

use App\Models\IdempotencyKey;
use App\Models\Notice;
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
        $schedule->call(fn () => touch('/tmp/schedule-heartbeat'))
            ->name('scheduler-heartbeat')
            ->everyMinute();

        $schedule->command('activitylog:clean --days=365')->weekly();
        $schedule->command('health:check')->everyFiveMinutes();

        $schedule->command('subscriptions:advance')->hourly()->withoutOverlapping();
        $schedule->command('notifications:daily')->hourlyAt(5)->withoutOverlapping();
        $schedule->command('model:prune', ['--model' => [IdempotencyKey::class, Notice::class]])->dailyAt('04:00');

        // Commande prevue, a planifier ici en meme temps que sa creation, jamais avant :
        //   backup:run   tous les jours a 03:00, production (phase 14)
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
