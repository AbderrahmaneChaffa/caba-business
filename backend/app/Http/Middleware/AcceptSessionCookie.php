<?php

namespace App\Http\Middleware;

use App\Support\BrowserSession;
use Closure;
use Illuminate\Http\Request;

/**
 * Presente a Sanctum le jeton que l'application web garde dans un cookie. Voir BrowserSession.
 */
class AcceptSessionCookie
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->headers->has('Authorization') && $token = BrowserSession::token($request)) {
            $request->headers->set('Authorization', "Bearer {$token}");
        }

        return $next($request);
    }
}
