<?php

namespace App\Services;

use App\Demo\DemoGuard;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use RuntimeException;
use Throwable;

/** Ce qui marche et ce qui ne marche pas : page « Systeme », surveillance exterieure, alertes par e-mail. */
class PlatformHealth
{
    /** Les deux services de fond signalent qu'ils tournent ; au-dela, ils sont arretes. */
    private const SILENCE_MINUTES = 5;

    private const MINIMUM_FREE_DISK = 0.1;

    public static function beat(string $service): void
    {
        // Redis en panne ne doit pas arreter le service qui donne signe de vie
        rescue(fn () => Cache::put("heartbeat:{$service}", now()->timestamp, 86400), report: false);
    }

    /** @return array<string, array{ok: bool, ms: int|null}> */
    public function services(): array
    {
        return [
            'database' => $this->check(fn () => DB::select('select 1')),
            'redis' => $this->check(fn () => Redis::connection()->ping()),
            'queue' => $this->check(fn () => Queue::size()),
            'storage' => $this->check(fn () => is_writable(storage_path('app')) ?: throw new RuntimeException('storage')),
            'worker' => $this->isBeating('queue'),
            'scheduler' => $this->isBeating('scheduler'),
        ];
    }

    /** Le strict necessaire pour repondre a une requete. */
    public function isServing(): bool
    {
        return $this->check(fn () => DB::select('select 1'))['ok'] && $this->check(fn () => Redis::connection()->ping())['ok'];
    }

    /**
     * Dates des dernieres sauvegardes, ou null si ce serveur n'en fait pas.
     *
     * @return array{success: ?Carbon, full: ?Carbon, check: ?Carbon, failure: ?Carbon, size_kb: ?int}|null
     */
    public function backups(): ?array
    {
        $folder = config('platform.backup_status');
        if (!$folder) {
            return null;
        }
        $read = fn (string $name) => is_readable("{$folder}/{$name}") ? trim((string) file_get_contents("{$folder}/{$name}")) : '';
        $date = fn (string $name) => rescue(fn () => ($text = $read($name)) === '' ? null : Carbon::parse($text), null, false);

        return [
            'success' => $date('last-success'), 'full' => $date('last-full'), 'check' => $date('last-check'), 'failure' => $date('last-failure'),
            'size_kb' => ctype_digit($read('size')) ? (int) $read('size') : null,
        ];
    }

    /** @return list<string> ce qui demande une intervention */
    public function problems(): array
    {
        $problems = array_keys(array_filter($this->services(), fn (array $service) => !$service['ok']));

        if ($backups = $this->backups()) {
            $isLate = !$backups['success']?->gte(now()->subMinutes(config('platform.backup_every_minutes') * 2 + 10));
            // Copie complete et essai de restauration : une fois par jour
            if ($isLate || !$backups['check']?->gte(now()->subHours(26))) {
                $problems[] = 'backup';
            }
        }
        $total = disk_total_space(storage_path('app'));
        if ($total && disk_free_space(storage_path('app')) / $total < self::MINIMUM_FREE_DISK) {
            $problems[] = 'disk';
        }
        if (rescue(fn () => DB::table('failed_jobs')->where('failed_at', '>=', now()->subDay())->exists(), false, false)) {
            $problems[] = 'failed_jobs';
        }
        if (!DemoGuard::allows() && config('app.debug')) {
            $problems[] = 'debug';
        }

        return $problems;
    }

    /** @return array{ok: bool, ms: null} */
    private function isBeating(string $service): array
    {
        $beat = rescue(fn () => Cache::get("heartbeat:{$service}"), null, false);

        return ['ok' => $beat !== null && $beat >= now()->subMinutes(self::SILENCE_MINUTES)->timestamp, 'ms' => null];
    }

    /** @return array{ok: bool, ms: int|null} */
    private function check(Closure $probe): array
    {
        $start = hrtime(true);
        try {
            $probe();

            return ['ok' => true, 'ms' => intdiv(hrtime(true) - $start, 1_000_000)];
        } catch (Throwable) {
            return ['ok' => false, 'ms' => null];
        }
    }
}
