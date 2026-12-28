<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * Define your route model bindings, pattern filters, and other route configuration.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();

        // Route model bindings
        Route::bind('workspace', function ($value) {
            // PostgreSQL rejette la comparaison d'une colonne uuid avec un texte quelconque
            return \App\Models\Workspace::where(Str::isUuid($value) ? 'id' : 'slug', $value)->firstOrFail();
        });

        // Meme raison : un identifiant mal forme est une adresse inconnue (404), pas une erreur de la base
        foreach ([
            'announcement', 'member', 'invitation', 'role', 'user', 'plan', 'subscription', 'access', 'notification', 'document', 'record',
            'currency', 'currencyExchange', 'exchangeRate', 'unit', 'category', 'expenseCategory', 'paymentMethod',
            'supplier', 'product', 'customer', 'trip', 'expense', 'purchase', 'item', 'reception', 'payment',
            'warehouse', 'transfer', 'adjustment', 'sale', 'return', 'invoice', 'listing', 'image', 'order', 'address', 'store', 'case',
        ] as $parameter) {
            Route::pattern($parameter, '[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}');
        }

        // L'interface est servie par nginx : Laravel ne repond qu'a l'API
        $this->routes(function () {
            Route::middleware('api')
                ->prefix('api/v1')
                ->group(base_path('routes/api.php'));
        });
    }

    /**
     * Limites propres a quelques routes ; la limite generale est tenue par ApiRateLimiter.
     */
    protected function configureRateLimiting(): void
    {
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