<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;

/**
 * Administration de la plateforme. Ce droit ne vient d'aucun role d'espace, et la session doit avoir
 * ete ouverte avec un code de double authentification.
 */
class EnsureSuperAdmin
{
    public const ABILITY = 'two-factor';

    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if (!$user?->is_super_admin) {
            throw new ApiException(403, 'ACCESS_DENIED', 'Platform administrators only.');
        }

        // tokenCan() repondrait oui a tout jeton « * » : la mention est cherchee telle quelle
        if (!$user->hasTwoFactor() || !in_array(self::ABILITY, $user->currentAccessToken()?->abilities ?? [], true)) {
            throw new ApiException(403, 'TWO_FACTOR_REQUIRED', 'Two-factor authentication is required for platform administration.');
        }

        return $next($request);
    }
}
