<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

class ApiRateLimiter
{
    /** Par personne. Une saisie rapide relit plusieurs listes a chaque enregistrement : 60 l'arretait. */
    private const PER_MINUTE = 120;

    private const STRICT_PER_MINUTE = 5;

    /** Vitrine de Caba Market, par adresse IP : beaucoup de visiteurs d'un operateur mobile partagent la meme. */
    private const MARKET_PER_MINUTE = 600;

    /** Commandes depuis une meme adresse IP. */
    private const ORDERS_PER_MINUTE = 20;

    /** Connexions depuis une meme adresse IP, tous comptes confondus. */
    private const LOGINS_PER_MINUTE = 20;

    /**
     * Routes exposees au bourrage d'identifiants, a l'envoi d'e-mails en masse ou aux robots.
     */
    private const STRICT_ROUTES = [
        'auth.register',
        'auth.forgot-password',
        'auth.reset-password',
        'auth.resend-verification',
        'workspaces.invitations.store',
        'workspaces.invitations.resend',
        'market.reports.store',
    ];

    public function handle(Request $request, Closure $next)
    {
        $buckets = $this->buckets($request);

        foreach ($buckets as $key => $limit) {
            if (RateLimiter::tooManyAttempts($key, $limit)) {
                $seconds = RateLimiter::availableIn($key);

                throw new TooManyRequestsHttpException($seconds, 'Too many requests. Please try again later.', headers: [
                    'X-RateLimit-Limit' => $limit,
                    'X-RateLimit-Remaining' => 0,
                    'X-RateLimit-Reset' => now()->addSeconds($seconds)->timestamp,
                ]);
            }
        }
        foreach (array_keys($buckets) as $key) {
            RateLimiter::hit($key, 60);
        }
        [$key, $limit] = [array_key_first($buckets), reset($buckets)];

        $response = $next($request);
        $response->headers->set('X-RateLimit-Limit', $limit);
        $response->headers->set('X-RateLimit-Remaining', RateLimiter::retriesLeft($key, $limit));
        $response->headers->set('X-RateLimit-Reset', now()->addSeconds(RateLimiter::availableIn($key))->timestamp);

        return $response;
    }

    /** Lues par l'application elle-meme a chaque page : elles n'entament pas le quota de travail. */
    private const NOTICE_ROUTES = ['platform.show', 'announcements.index'];

    /**
     * Un compteur par route sensible, distinct du compteur general : sinon la navigation normale epuise la
     * limite de connexion.
     *
     * @return non-empty-array<string, int> le compteur annonce dans la reponse vient en premier
     */
    private function buckets(Request $request): array
    {
        $route = (string) $request->route()?->getName();

        // Les abonnes d'un operateur mobile partagent souvent une adresse IP : cinq essais par compte, et un
        // plafond plus large pour l'adresse, contre l'essai d'un mot de passe sur beaucoup de comptes
        if ($route === 'auth.login') {
            $email = $request->input('email');
            $account = sha1(is_string($email) ? Str::lower(trim($email)) : '');

            return [
                "strict:{$route}:{$request->ip()}:{$account}" => self::STRICT_PER_MINUTE,
                "strict:{$route}:{$request->ip()}" => self::LOGINS_PER_MINUTE,
            ];
        }
        if (in_array($route, self::STRICT_ROUTES, true)) {
            return ["strict:{$route}:{$request->ip()}" => self::STRICT_PER_MINUTE];
        }

        // Numero et telephone : cinq essais par commande, d'ou qu'ils viennent, et un plafond par adresse
        if ($route === 'market.orders.find') {
            $number = $request->input('number');
            $order = sha1(is_string($number) ? Str::upper(preg_replace('/[^A-Za-z0-9]/', '', $number)) : '');

            return ["strict:{$route}:{$order}" => self::STRICT_PER_MINUTE, "strict:{$route}:{$request->ip()}" => self::LOGINS_PER_MINUTE];
        }
        if ($route === 'market.orders.store') {
            return ["strict:{$route}:{$request->ip()}" => self::ORDERS_PER_MINUTE];
        }
        // Relire le panier n'ecrit rien
        if (($request->isMethodSafe() || $route === 'market.cart') && str_starts_with($route, 'market.') && !str_starts_with($route, 'market.account.')) {
            return ["market:{$request->ip()}" => self::MARKET_PER_MINUTE];
        }

        $user = $request->user('sanctum');
        $scope = in_array($route, self::NOTICE_ROUTES, true) ? 'notices:' : '';

        return [$scope . ($user ? "user:{$user->id}" : "ip:{$request->ip()}") => self::PER_MINUTE];
    }
}
