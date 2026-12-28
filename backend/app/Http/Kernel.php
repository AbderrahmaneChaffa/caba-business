<?php

namespace App\Http;

use Illuminate\Foundation\Http\Kernel as HttpKernel;

class Kernel extends HttpKernel
{
    /**
     * The application's global HTTP middleware stack.
     *
     * These middleware are run during every request to your application.
     *
     * @var array<int, class-string|string>
     */
    protected $middleware = [
        \App\Http\Middleware\TrustProxies::class,
        \Illuminate\Http\Middleware\HandleCors::class,
        \App\Http\Middleware\PreventRequestsDuringMaintenance::class,
        \Illuminate\Foundation\Http\Middleware\ValidatePostSize::class,
        \Illuminate\Foundation\Http\Middleware\TrimStrings::class,
        \Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull::class,
    ];

    /**
     * The application's route middleware groups.
     *
     * @var array<string, array<int, class-string|string>>
     */
    protected $middlewareGroups = [
        'api' => [
            \App\Http\Middleware\LeaveWorkspace::class,
            \App\Http\Middleware\AcceptSessionCookie::class,
            \App\Http\Middleware\SetLocale::class,
            \App\Http\Middleware\ApiRateLimiter::class,
            \Illuminate\Routing\Middleware\SubstituteBindings::class,
        ],
    ];

    /**
     * The application's route middleware.
     *
     * These middleware may be assigned to groups or used individually.
     *
     * @var array<string, class-string|string>
     */
    protected $routeMiddleware = [
        'auth' => \Illuminate\Auth\Middleware\Authenticate::class,
        'cache.headers' => \Illuminate\Http\Middleware\SetCacheHeaders::class,
        'can' => \Illuminate\Auth\Middleware\Authorize::class,
        'signed' => \Illuminate\Routing\Middleware\ValidateSignature::class,
        'throttle' => \Illuminate\Routing\Middleware\ThrottleRequests::class,
        'verified' => \App\Http\Middleware\EnsureEmailIsVerified::class,

        // Custom middleware
        'superadmin' => \App\Http\Middleware\EnsureSuperAdmin::class,
        'active' => \App\Http\Middleware\EnsureUserIsActive::class,
        'tenant' => \App\Http\Middleware\ResolveTenant::class,
        'workspace' => \App\Http\Middleware\ValidateWorkspaceAccess::class,
        'role' => \App\Http\Middleware\CheckRole::class,
        'permission' => \App\Http\Middleware\CheckPermission::class,
        'feature' => \App\Http\Middleware\CheckFeatureAccess::class,
        'market' => \App\Http\Middleware\EnterMarket::class,
        'market.account' => \App\Http\Middleware\EnterMarketAccount::class,
    ];

    /**
     * The priority-sorted list of middleware.
     *
     * This forces non-global middleware to always be in the given order.
     *
     * @var array<class-string>
     */
    protected $middlewarePriority = [
        \Illuminate\Auth\Middleware\Authenticate::class,
        \App\Http\Middleware\EnsureUserIsActive::class,
        \App\Http\Middleware\EnsureEmailIsVerified::class,
        // Avant la recherche des identifiants : un refus ne dit pas si la fiche existe
        \App\Http\Middleware\EnsureSuperAdmin::class,
        \Illuminate\Routing\Middleware\SubstituteBindings::class,
        \App\Http\Middleware\ResolveTenant::class,
        \App\Http\Middleware\ValidateWorkspaceAccess::class,
        \Illuminate\Auth\Middleware\Authorize::class,
    ];
}