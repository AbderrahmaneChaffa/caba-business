<?php

namespace App\Console;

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

        // Commandes prevues, a planifier ici en meme temps que leur creation, jamais avant :
        //   subscriptions:check-expiring-trials   tous les jours a 09:00
        //   subscriptions:process-renewals        tous les jours a 02:00
        //   subscriptions:check-past-due          tous les jours a 10:00
        //   subscriptions:expire-grace-periods    tous les jours a 03:00
        //   subscriptions:generate-invoices       le 1er du mois a 04:00
        //   subscriptions:reset-monthly-usage     toutes les heures
        //   subscriptions:send-usage-warnings     tous les jours a 09:00
        //   profitability:generate-snapshots      tous les jours a 01:00
        //   profitability:recalculate-outdated    toutes les semaines
        //   ai:reset-monthly-quotas               le 1er du mois a 00:00
        //   ai:cleanup-old-interactions           tous les jours a 04:00
        //   backup:run                            tous les jours a 03:00, production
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