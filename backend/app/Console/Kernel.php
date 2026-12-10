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
        // ========================================================================
        // SUBSCRIPTION & BILLING JOBS
        // ========================================================================
        $schedule->command('subscriptions:check-expiring-trials')->dailyAt('09:00');
        $schedule->command('subscriptions:process-renewals')->dailyAt('02:00');
        $schedule->command('subscriptions:check-past-due')->dailyAt('10:00');
        $schedule->command('subscriptions:expire-grace-periods')->dailyAt('03:00');
        $schedule->command('subscriptions:generate-invoices')->monthlyOn(1, '04:00');
        $schedule->command('subscriptions:reset-monthly-usage')->hourly();
        $schedule->command('subscriptions:send-usage-warnings')->dailyAt('09:00');

        // ========================================================================
        // FINANCIAL CALCULATIONS
        // ========================================================================
        $schedule->command('profitability:generate-snapshots')->dailyAt('01:00');
        $schedule->command('profitability:recalculate-outdated')->weekly();

        // ========================================================================
        // AI USAGE & QUOTAS
        // ========================================================================
        $schedule->command('ai:reset-monthly-quotas')->monthlyOn(1, '00:00');
        $schedule->command('ai:cleanup-old-interactions')->dailyAt('04:00');

        // ========================================================================
        // SYSTEM MAINTENANCE
        // ========================================================================
        $schedule->command('telescope:prune --hours=72')->dailyAt('05:00');
        $schedule->command('activitylog:clean --days=365')->weekly();
        $schedule->command('cache:forget-spatie-query-builder')->hourly();

        // ========================================================================
        // HEALTH CHECKS
        // ========================================================================
        $schedule->command('health:check')->everyFiveMinutes();

        // ========================================================================
        // BACKUP (Production only - disabled in local)
        // ========================================================================
        // $schedule->command('backup:run')->dailyAt('03:00')->environments('production');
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