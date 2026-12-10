<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

class ApiRateLimiter
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next)
    {
        // Determine rate limit key
        $key = $this->getRateLimitKey($request);

        // Determine limit based on route
        $limit = $this->getRateLimit($request);

        if ($limit > 0 && RateLimiter::tooManyAttempts($key, $limit)) {
            $seconds = RateLimiter::availableIn($key);

            throw new TooManyRequestsHttpException(
                $seconds,
                'Too many requests. Please try again later.',
                [
                    'Retry-After' => $seconds,
                    'X-RateLimit-Limit' => $limit,
                    'X-RateLimit-Remaining' => 0,
                    'X-RateLimit-Reset' => now()->addSeconds($seconds)->timestamp,
                ]
            );
        }

        // Increment attempts
        RateLimiter::hit($key, 60); // 1 minute decay

        $response = $next($request);

        // Add rate limit headers
        $response->headers->set('X-RateLimit-Limit', $limit);
        $response->headers->set('X-RateLimit-Remaining', RateLimiter::retriesLeft($key, $limit));
        $response->headers->set('X-RateLimit-Reset', now()->addSeconds(RateLimiter::availableIn($key))->timestamp);

        return $response;
    }

    /**
     * Get the rate limit key for the request.
     */
    protected function getRateLimitKey(Request $request): string
    {
        $workspace = $request->user()?->currentWorkspace;

        if ($workspace) {
            return "workspace:{$workspace->id}";
        }

        return $request->ip();
    }

    /**
     * Get the rate limit for the current route.
     */
    protected function getRateLimit(Request $request): int
    {
        $routeName = $request->route()?->getName();

        // Auth endpoints - strict limit
        if (str_starts_with($routeName, 'auth.')) {
            return 5; // 5 requests per minute
        }

        // AI endpoints - moderate limit
        if (str_starts_with($routeName, 'api.ai.') || str_starts_with($routeName, 'api.voice.') || str_starts_with($routeName, 'api.ocr.')) {
            return 20; // 20 requests per minute
        }

        // Export endpoints - strict limit
        if (str_contains($routeName, 'export')) {
            return 5; // 5 requests per minute
        }

        // General API - standard limit
        return 60; // 60 requests per minute
    }
}