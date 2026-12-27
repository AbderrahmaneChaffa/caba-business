<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\WithFaker;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase, WithFaker;

    /**
     * Creates the application.
     */
    public function createApplication()
    {
        // Force SQLite for testing
        putenv('DB_CONNECTION=sqlite');
        putenv('DB_DATABASE=:memory:');
        $_ENV['DB_CONNECTION'] = 'sqlite';
        $_ENV['DB_DATABASE'] = ':memory:';
        
        // Set a valid app key for encryption (32 bytes base64 encoded)
        putenv('APP_KEY=base64:S1aj4my2BcNuZopSLLk5dQcTqE8gNMDn9TuUvDjV4D4=');
        $_ENV['APP_KEY'] = 'base64:S1aj4my2BcNuZopSLLk5dQcTqE8gNMDn9TuUvDjV4D4=';
        
        $app = require __DIR__ . '/../bootstrap/app.php';

        $app->make('Illuminate\Contracts\Console\Kernel')->bootstrap();

        // Ensure the database connection is set to sqlite
        $app['config']->set('database.default', 'sqlite');
        $app['config']->set('database.connections.sqlite', [
            'driver' => 'sqlite',
            'database' => ':memory:',
            'prefix' => '',
        ]);

        // Configure mail for testing
        $app['config']->set('mail.default', 'log');
        $app['config']->set('mail.mailers.log', [
            'transport' => 'log',
            'channel' => 'mail',
        ]);

        return $app;
    }
}