<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * The path to the "home" route for your application.
     *
     * Typically, users are redirected here after authentication.
     *
     * @var string
     */
    public const HOME = '/dashboard';

    /**
     * Define your route model bindings, pattern filters, and other route configuration.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();

        $this->routes(function () {
            Route::middleware('api')
                ->prefix('api/v1')
                ->group(base_path('routes/api.php'));

            Route::middleware('web')
                ->group(base_path('routes/web.php'));

            Route::middleware('sanctum')
                ->prefix('sanctum')
                ->group(base_path('routes/sanctum.php'));
        });

        // Route model bindings
        Route::bind('workspace', function ($value) {
            return \App\Models\Workspace::where('id', $value)
                ->orWhere('slug', $value)
                ->firstOrFail();
        });
    }

    /**
     * Configure the rate limiters for the application.
     */
    protected function configureRateLimiting(): void
    {
        // API rate limiter
        RateLimiter::for('api', function (Request $request) {
            $workspace = $request->user()?->currentWorkspace;
            $key = $workspace ? "workspace:{$workspace->id}" : $request->ip();

            return Limit::perMinute(60)->by($key);
        });

        // Auth rate limiter
        RateLimiter::for('auth', function (Request $request) {
            return Limit::perMinute(5)->by($request->ip());
        });

        // AI rate limiter
        RateLimiter::for('ai', function (Request $request) {
            $workspace = $request->user()?->currentWorkspace;
            $key = $workspace ? "ai:{$workspace->id}" : $request->ip();

            return Limit::perMinute(20)->by($key);
        });

        // Export rate limiter
        RateLimiter::for('export', function (Request $request) {
            return Limit::perMinute(5)->by($request->user()?->id ?? $request->ip());
        });
    }
}