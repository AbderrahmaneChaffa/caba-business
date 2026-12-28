<?php

namespace App\Http\Controllers\Api\Admin;

use App\AI\LanguageModel;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use App\Models\SystemSetting;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use Throwable;

/** Etat des services, pannes, et reglages de la plateforme. Aucun secret ni adresse interne n'est renvoye. */
class SystemController extends Controller
{
    public function show(): JsonResponse
    {
        $model = app(LanguageModel::class);
        $calls = DB::table('ai_usage_logs');
        $applied = DB::table('migrations')->count();

        return response()->json(['data' => [
            'services' => [
                'database' => $this->check(fn () => DB::select('select 1')),
                'redis' => $this->check(fn () => Redis::connection()->ping()),
                'queue' => $this->check(fn () => Queue::size()),
                'storage' => $this->check(fn () => is_writable(storage_path('app')) ?: throw new \RuntimeException('storage')),
            ],
            'assistant' => [
                'configured' => $model->isConfigured(),
                'month' => (int) $calls->clone()->where('created_at', '>=', now()->startOfMonth())->sum('total_tokens'),
                'day' => $calls->clone()->where('created_at', '>=', now()->subDay())->count(),
                'day_failed' => $calls->clone()->where('created_at', '>=', now()->subDay())->where('status', '<>', 'success')->count(),
                // Motif technique (« HTTP 401 », « no answer in time ») : ni texte, ni cle
                'last_error' => $calls->clone()->where('created_at', '>=', now()->subDay())->where('status', '<>', 'success')->latest()->value('error_message'),
            ],
            'queue' => ['pending' => rescue(fn () => Queue::size(), null, false), 'failed' => DB::table('failed_jobs')->count()],
            'database_mb' => (int) round(DB::scalar('select pg_database_size(current_database())') / 1024 / 1024),
            'documents_mb' => (int) ceil(DB::table('documents')->sum('file_size') / 1024 / 1024),
            'disk_free_gb' => (int) floor((disk_free_space(storage_path()) ?: 0) / 1024 ** 3),
            'migrations' => ['applied' => $applied, 'pending' => max(0, count(glob(database_path('migrations/*.php'))) - $applied)],
            'versions' => ['php' => PHP_VERSION, 'laravel' => app()->version()],
            'environment' => app()->environment(),
            // A desactiver en production : les messages d'erreur internes seraient visibles
            'debug' => (bool) config('app.debug'),
            'errors' => PlatformLog::where('category', PlatformLog::SYSTEM)->latest('created_at')->limit(20)->get()
                ->map(fn (PlatformLog $log) => ['id' => $log->id, 'label' => $log->label, 'details' => $log->details, 'at' => $log->created_at]),
            'failed_jobs' => DB::table('failed_jobs')->latest('failed_at')->limit(20)->get()->map(fn (object $job) => [
                'id' => $job->uuid,
                'name' => class_basename(json_decode($job->payload, true)['displayName'] ?? ''),
                // Premiere ligne seulement : la suite peut contenir une adresse ou un jeton
                'error' => Str::limit(Str::before($job->exception, ':'), 120),
                'at' => $job->failed_at,
            ]),
        ]]);
    }

    /** Relance un envoi en echec, par exemple apres une panne du service d'e-mails. */
    public function retry(string $job): JsonResponse
    {
        if (!Str::isUuid($job) || !DB::table('failed_jobs')->where('uuid', $job)->exists()) {
            throw new ApiException(404, 'NOT_FOUND', 'Failed job not found.');
        }
        Artisan::call('queue:retry', ['id' => [$job]]);
        PlatformLog::record(PlatformLog::ADMIN, 'job_retried', details: ['job' => $job]);

        return $this->show();
    }

    public function settings(): JsonResponse
    {
        return response()->json(['data' => SystemSetting::current()]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'registrations_open' => ['required', 'boolean'],
            'support_email' => ['nullable', 'email', 'max:191'],
            'support_phone' => ['nullable', 'string', 'max:30'],
            'ai_enabled' => ['sometimes', 'boolean'],
            'transfer_holder' => ['sometimes', 'nullable', 'string', 'max:191', 'required_with:transfer_account'],
            'transfer_bank' => ['sometimes', 'nullable', 'string', 'max:191'],
            // Chiffres, lettres et espaces : un RIB, un RIP ou un numero CCP avec sa cle
            'transfer_account' => ['sometimes', 'nullable', 'string', 'max:60', 'regex:/^[A-Za-z0-9 \/-]+$/'],
            'transfer_note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);
        DB::transaction(function () use ($data) {
            $before = SystemSetting::current();
            SystemSetting::store([...$data, ...array_map('boolval', Arr::only($data, ['registrations_open', 'ai_enabled']))]);
            $after = SystemSetting::current();
            if ($changed = array_diff_assoc(array_map('json_encode', $after), array_map('json_encode', $before))) {
                PlatformLog::record(PlatformLog::ADMIN, 'settings_updated', details: ['before' => array_intersect_key($before, $changed), 'after' => array_intersect_key($after, $changed)]);
            }
        });

        return $this->settings();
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
