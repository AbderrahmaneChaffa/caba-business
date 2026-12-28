<?php

namespace App\Console\Commands;

use App\Models\PlatformLog;
use App\Notifications\PlatformAlert;
use App\Services\PlatformHealth;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

class WatchPlatform extends Command
{
    protected $signature = 'platform:watch';

    protected $description = 'Signale un service arrete, une sauvegarde manquee ou un disque presque plein';

    public function handle(PlatformHealth $health): int
    {
        // Dans un fichier : Redis peut etre justement ce qui est en panne
        $memory = Cache::store('file');
        $known = $memory->get('platform-problems', []);
        $problems = $health->problems();
        $memory->forever('platform-problems', $problems);

        if (!$problems) {
            $this->info('Tout fonctionne.');

            return self::SUCCESS;
        }
        $this->warn('A verifier : ' . implode(', ', $problems));
        $new = array_values(array_diff($problems, $known));
        // Un probleme qui dure est rappele une fois par jour
        if (!$new && $memory->get('platform-reminded') === now()->toDateString()) {
            return self::FAILURE;
        }
        $memory->forever('platform-reminded', now()->toDateString());
        rescue(fn () => PlatformLog::record(PlatformLog::SYSTEM, 'alert', details: ['problems' => $problems]), report: false);
        if ($email = config('platform.alert_email')) {
            // Tout de suite, sans la file d'attente : elle peut etre arretee
            Notification::route('mail', $email)->notifyNow(new PlatformAlert($problems));
        }

        return self::FAILURE;
    }
}
