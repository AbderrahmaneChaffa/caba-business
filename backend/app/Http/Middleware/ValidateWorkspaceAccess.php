<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class ValidateWorkspaceAccess
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if (!$user) {
            return $next($request);
        }

        $workspaceId = app('current_workspace_id');

        if (!$workspaceId) {
            return $next($request);
        }

        // Check if user has access to this workspace
        $hasAccess = $user->workspaces()
            ->where('workspaces.id', $workspaceId)
            ->where('workspace_members.status', 'active')
            ->exists();

        if (!$hasAccess) {
            throw new AccessDeniedHttpException('Access denied to this workspace.');
        }

        return $next($request);
    }
}