<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CheckRole
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = $request->user();

        if (!$user) {
            throw new AccessDeniedHttpException('Authentication required.');
        }

        $membership = $user->currentWorkspaceMembership;

        if (!$membership) {
            throw new AccessDeniedHttpException('No workspace membership found.');
        }

        $userRole = $membership->role?->name;

        if (!$userRole || !in_array($userRole, $roles)) {
            throw new AccessDeniedHttpException("This action requires one of the following roles: " . implode(', ', $roles));
        }

        return $next($request);
    }
}