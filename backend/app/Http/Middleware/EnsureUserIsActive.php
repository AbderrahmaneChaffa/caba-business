<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;

/**
 * Un compte desactive perd l'acces immediatement, meme avec un jeton encore valide.
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->user()?->is_active) {
            throw new ApiException(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated. Please contact support.');
        }

        return $next($request);
    }
}
