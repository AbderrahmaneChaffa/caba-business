<?php

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Foundation\Testing\WithFaker;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase, WithFaker;

    /**
     * Les vrais seeders, une seule fois apres les migrations : les tests couvrent les roles,
     * permissions et plans reellement livres.
     */
    protected bool $seed = true;

    public function createApplication()
    {
        foreach ($this->isolatedEnvironment() as $name => $value) {
            putenv("{$name}={$value}");
            $_ENV[$name] = $_SERVER[$name] = $value;
        }

        $app = require __DIR__ . '/../bootstrap/app.php';
        $app->make(Kernel::class)->bootstrap();

        // RefreshDatabase efface toutes les tables : refuser toute base qui n'est pas dediee aux tests,
        // y compris si une configuration en cache a remplace les valeurs ci-dessus.
        $database = (string) $app['config']->get('database.connections.' . $app['config']->get('database.default') . '.database');

        if ($database !== ':memory:' && !str_ends_with($database, '_test')) {
            throw new RuntimeException("Tests refuses : la base « {$database} » n'est pas une base de test.");
        }

        return $app;
    }

    /**
     * Les variables DB_* et REDIS_* du conteneur de developpement ne sont jamais utilisees.
     * PostgreSQL et Redis ne servent que s'ils sont designes par TEST_* (docker-compose.test.yml).
     *
     * @return array<string, string>
     */
    private function isolatedEnvironment(): array
    {
        $common = [
            'APP_ENV' => 'testing',
            'APP_KEY' => 'base64:S1aj4my2BcNuZopSLLk5dQcTqE8gNMDn9TuUvDjV4D4=',
            'APP_DEBUG' => 'false',
            'FRONTEND_URL' => 'http://app.test',
            'SESSION_DRIVER' => 'array',
            'QUEUE_CONNECTION' => 'sync',
            'MAIL_MAILER' => 'array',
            'BCRYPT_ROUNDS' => '4',
        ];

        if ($host = getenv('TEST_DB_HOST')) {
            return $common + [
                'DB_CONNECTION' => 'pgsql',
                'DB_HOST' => $host,
                'DB_PORT' => '5432',
                'DB_DATABASE' => (string) getenv('TEST_DB_DATABASE'),
                'DB_USERNAME' => (string) getenv('TEST_DB_USERNAME'),
                'DB_PASSWORD' => (string) getenv('TEST_DB_PASSWORD'),
                'CACHE_DRIVER' => 'redis',
                'REDIS_HOST' => (string) getenv('TEST_REDIS_HOST'),
                'REDIS_PASSWORD' => (string) getenv('TEST_REDIS_PASSWORD'),
                'REDIS_CACHE_DB' => getenv('TEST_REDIS_CACHE_DB') ?: '1',
            ];
        }

        return $common + [
            'DB_CONNECTION' => 'sqlite',
            'DB_DATABASE' => ':memory:',
            'CACHE_DRIVER' => 'array',
            'REDIS_HOST' => 'redis.invalid',
        ];
    }
}
