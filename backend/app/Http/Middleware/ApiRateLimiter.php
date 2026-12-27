<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

class ApiRateLimiter
{
    private const PER_MINUTE = 60;

    private const STRICT_PER_MINUTE = 5;

    /**
     * Routes exposees au bourrage d'identifiants ou a l'envoi d'e-mails en masse.
     */
    private const STRICT_ROUTES = [
        'auth.register',
        'auth.login',
        'auth.forgot-password',
        'auth.reset-password',
        'auth.resend-verification',
        'workspaces.invitations.store',
        'workspaces.invitations.resend',
    ];

    public function handle(Request $request, Closure $next)
    {
        [$key, $limit] = $this->bucket($request);

        if (RateLimiter::tooManyAttempts($key, $limit)) {
            $seconds = RateLimiter::availableIn($key);

            throw new TooManyRequestsHttpException($seconds, 'Too many requests. Please try again later.', headers: [
                'X-RateLimit-Limit' => $limit,
                'X-RateLimit-Remaining' => 0,
                'X-RateLimit-Reset' => now()->addSeconds($seconds)->timestamp,
            ]);
        }

        RateLimiter::hit($key, 60);

        $response = $next($request);
        $response->headers->set('X-RateLimit-Limit', $limit);
        $response->headers->set('X-RateLimit-Remaining', RateLimiter::retriesLeft($key, $limit));
        $response->headers->set('X-RateLimit-Reset', now()->addSeconds(RateLimiter::availableIn($key))->timestamp);

        return $response;
    }

    /** Lues par l'application elle-meme a chaque page : elles n'entament pas le quota de travail. */
    private const NOTICE_ROUTES = ['platform.show', 'announcements.index'];

    /**
     * Un compteur par route sensible, distinct du compteur general : sinon la navigation
     * normale epuise la limite de connexion.
     *
     * @return array{0: string, 1: int}
     */
    private function bucket(Request $request): array
    {
        $route = (string) $request->route()?->getName();

        if (in_array($route, self::STRICT_ROUTES, true)) {
            return ["strict:{$route}:{$request->ip()}", self::STRICT_PER_MINUTE];
        }

        $user = $request->user('sanctum');

        $scope = in_array($route, self::NOTICE_ROUTES, true) ? 'notices:' : '';

        return [$scope . ($user ? "user:{$user->id}" : "ip:{$request->ip()}"), self::PER_MINUTE];
    }
}
