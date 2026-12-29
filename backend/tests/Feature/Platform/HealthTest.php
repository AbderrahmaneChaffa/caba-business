<?php

use App\Models\PlatformLog;
use App\Notifications\PlatformAlert;
use App\Services\PlatformHealth;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Redis;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    Notification::fake();
    Cache::store('file')->flush();
    PlatformHealth::beat('queue');
    PlatformHealth::beat('scheduler');
    $this->folder = sys_get_temp_dir() . '/sauvegardes-' . getmypid();
    File::ensureDirectoryExists($this->folder);
    config(['platform.alert_email' => 'exploitant@exemple.test', 'platform.backup_status' => $this->folder]);
    $this->backedUp = function (string $name, string $when = 'now') {
        File::put("{$this->folder}/{$name}", now()->modify($when)->toIso8601String() . "\n");
    };
    ($this->backedUp)('last-success');
    ($this->backedUp)('last-check');
});

afterEach(function () {
    File::deleteDirectory($this->folder);
    Cache::store('file')->flush();
});

test('l etat public ne dit que « ok » ou « en panne »', function () {
    foreach (['health', 'health/watch'] as $path) {
        $response = $this->getJson("/api/v1/{$path}")->assertOk()->assertJsonPath('status', 'ok');
        expect(array_keys($response->json()))->toBe(['status', 'timestamp']);
    }
    ($this->backedUp)('last-success', '-3 hours');
    $response = $this->getJson('/api/v1/health/watch')->assertStatus(503)->assertJsonPath('status', 'failing');
    expect(array_keys($response->json()))->toBe(['status', 'timestamp']);
    // Une sauvegarde manquee n'empeche pas de servir les commercants : Docker ne doit pas y toucher
    $this->getJson('/api/v1/health')->assertOk();
});

test('chaque panne est reconnue', function (Closure $break, array $problems) {
    $break($this);

    expect(app(PlatformHealth::class)->problems())->toBe($problems);
})->with([
    'rien' => [fn () => null, []],
    'envois arretes' => [fn () => Cache::put('heartbeat:queue', now()->subMinutes(6)->timestamp), ['worker']],
    'taches planifiees jamais lancees' => [fn () => Cache::forget('heartbeat:scheduler'), ['scheduler']],
    'sauvegarde en retard' => [fn ($test) => ($test->backedUp)('last-success', '-71 minutes'), ['backup']],
    'restauration plus essayee' => [fn ($test) => ($test->backedUp)('last-check', '-27 hours'), ['backup']],
    'aucune sauvegarde encore' => [fn ($test) => File::cleanDirectory($test->folder), ['backup']],
    'date illisible' => [fn ($test) => File::put("{$test->folder}/last-success", '???'), ['backup']],
    'poste de developpement, sans sauvegarde' => [fn () => config(['platform.backup_status' => null]), []],
    'envoi en echec' => [fn () => DB::table('failed_jobs')->insert(['uuid' => fake()->uuid(), 'connection' => 'redis', 'queue' => 'default', 'payload' => '{}', 'exception' => 'x', 'failed_at' => now()]), ['failed_jobs']],
]);

test('Redis en panne : l application se dit en panne, sans planter', function () {
    Redis::shouldReceive('connection')->andThrow(new RedisException('Connection refused'));

    expect(app(PlatformHealth::class)->isServing())->toBeFalse();
});

test('l exploitant est prevenu une fois par probleme, puis rappele chaque jour', function () {
    $sent = fn () => Notification::sent(new AnonymousNotifiable, PlatformAlert::class)->count();
    $this->artisan('platform:watch')->assertSuccessful();
    expect($sent())->toBe(0);

    ($this->backedUp)('last-success', '-3 hours');
    $this->artisan('platform:watch')->assertFailed();
    $this->artisan('platform:watch')->assertFailed();
    expect($sent())->toBe(1)
        ->and(PlatformLog::where('event', 'alert')->sole()->details)->toBe(['problems' => ['backup']]);

    // Un second probleme le meme jour
    Cache::forget('heartbeat:scheduler');
    $this->artisan('platform:watch')->assertFailed();
    expect($sent())->toBe(2);
    $mail = (new PlatformAlert(['scheduler', 'backup']))->toMail(new AnonymousNotifiable)->render();
    expect((string) $mail)->toContain(__('mail.alert.backup'))->toContain(__('mail.alert.scheduler'))->toContain('/admin/system')->not->toContain('mail.alert.');

    $this->travelTo(now()->addDay());
    PlatformHealth::beat('queue');
    $this->artisan('platform:watch')->assertFailed();
    expect($sent())->toBe(3);
});

test('chaque alerte a son texte dans les trois langues', function () {
    foreach (['fr', 'en', 'ar'] as $locale) {
        foreach (['database', 'redis', 'queue', 'storage', 'worker', 'scheduler', 'backup', 'disk', 'failed_jobs', 'debug'] as $problem) {
            expect(__("mail.alert.{$problem}", locale: $locale))->not->toStartWith('mail.');
        }
    }
});

test('en production, les erreurs vont au journal de Docker', function () {
    // Un canal mal declare ne se voit pas : Laravel se rabat sur un fichier que personne ne lit
    $handlers = Log::channel('stderr')->getLogger()->getHandlers();

    expect($handlers)->toHaveCount(1)->and($handlers[0]->getUrl())->toBe('php://stderr');
});
