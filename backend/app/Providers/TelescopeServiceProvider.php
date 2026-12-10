<?php

namespace App\Providers;

use Laravel\Telescope\TelescopeServiceProvider as BaseTelescopeServiceProvider;

class TelescopeServiceProvider extends BaseTelescopeServiceProvider
{
    /**
     * Register the Telescope service provider.
     */
    public function register(): void
    {
        // Only register Telescope in local/development environments
        if ($this->app->environment('local', 'staging')) {
            parent::register();
        }
    }

    /**
     * Get the Telescope configuration.
     */
    protected function gate(): \Closure
    {
        return function ($user) {
            // Allow access in local environment
            if (app()->environment('local')) {
                return true;
            }

            // In staging/production, only allow admin users
            return $user && $user->hasRole('admin');
        };
    }
}