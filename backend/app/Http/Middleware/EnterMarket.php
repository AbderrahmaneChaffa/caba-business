<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\SystemSetting;
use App\Support\CurrentWorkspace;
use Closure;
use Illuminate\Http\Request;

/**
 * Pages publiques de Caba Market. Des ici, la base ne montre que les boutiques ouvertes et ce qu'elles publient.
 */
class EnterMarket
{
    public function handle(Request $request, Closure $next)
    {
        if (!SystemSetting::current()['market_open']) {
            throw new ApiException(403, 'MARKET_CLOSED', 'Caba Market is not open yet.');
        }
        CurrentWorkspace::enterMarket();

        return $next($request);
    }
}
