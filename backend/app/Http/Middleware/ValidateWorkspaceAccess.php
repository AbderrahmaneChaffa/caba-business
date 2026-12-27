<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;

/**
 * Second verrou apres ResolveTenant : refuse toute requete sans appartenance verifiee.
 */
class ValidateWorkspaceAccess
{
    public function handle(Request $request, Closure $next)
    {
        $membership = $request->user()?->currentWorkspaceMembership;

        if (!$membership || $membership->workspace_id !== app('current_workspace_id')) {
            throw new ApiException(403, 'ACCESS_DENIED', 'Access denied to this workspace.');
        }

        return $next($request);
    }
}
