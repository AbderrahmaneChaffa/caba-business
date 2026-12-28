<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Services\PlanLimits;
use Closure;
use Illuminate\Http\Request;

/** Fonction absente de l'offre de l'espace. A placer apres « tenant ». */
class CheckFeatureAccess
{
    public function __construct(private readonly PlanLimits $limits)
    {
    }

    public function handle(Request $request, Closure $next, string $feature)
    {
        if (!$this->limits->includes(app('current_workspace'), $feature)) {
            throw new ApiException(403, 'FEATURE_NOT_IN_PLAN', "Your plan does not include this function ({$feature}).");
        }

        return $next($request);
    }
}
