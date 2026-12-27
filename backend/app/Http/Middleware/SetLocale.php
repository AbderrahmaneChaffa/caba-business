<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Langue des messages de validation, d'apres Accept-Language.
 */
class SetLocale
{
    public const SUPPORTED = ['fr', 'ar', 'en'];

    public function handle(Request $request, Closure $next)
    {
        app()->setLocale($request->getPreferredLanguage(self::SUPPORTED));

        return $next($request);
    }
}
