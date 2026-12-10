<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CheckPermission
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string ...$permissions)
    {
        $user = $request->user();

        if (!$user) {
            throw new AccessDeniedHttpException('Authentication required.');
        }

        $membership = $user->currentWorkspaceMembership;

        if (!$membership) {
            throw new AccessDeniedHttpException('No workspace membership found.');
        }

        // Check if user has any of the required permissions
        $hasPermission = $membership->role->permissions()
            ->whereIn('permissions.name', $permissions)
            ->exists();

        if (!$hasPermission) {
            throw new AccessDeniedHttpException("This action requires one of the following permissions: " . implode(', ', $permissions));
        }

        return $next($request);
    }
}