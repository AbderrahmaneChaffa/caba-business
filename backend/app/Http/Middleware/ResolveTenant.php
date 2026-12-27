<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class ResolveTenant
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next)
    {
        // Skip tenant resolution for certain routes
        if ($this->shouldSkipTenantResolution($request)) {
            return $next($request);
        }

        // Extract workspace ID from request
        $workspaceId = $this->extractWorkspaceId($request);

        if (!$workspaceId) {
            // For web routes, try to get from session (only if session is available)
            if ($request->hasSession() && $request->session()->has('workspace_id')) {
                $workspaceId = $request->session()->get('workspace_id');
            }
        }

        if (!$workspaceId) {
            return $this->workspaceRequiredResponse($request);
        }

        // Validate workspace exists and is active
        $workspace = $this->validateWorkspace($workspaceId);

        // Validate user membership
        $user = $request->user();

        if ($user) {
            $membership = $this->validateMembership($workspace, $user);

            // Attach membership to user for policies
            $user->currentWorkspaceMembership = $membership;
            $user->currentWorkspace = $workspace;
        }

        // Set workspace context for global scopes
        App::instance('current_workspace_id', $workspace->id);
        App::instance('current_workspace', $workspace);
        config(['workspace.id' => $workspace->id]);

        // Store in session for subsequent requests (only if session is available)
        if ($request->hasSession()) {
            $request->session()->put('workspace_id', $workspace->id);
        }

        // Add workspace header to response for debugging
        $response = $next($request);
        $response->headers->set('X-Workspace-ID', $workspace->id);

        return $response;
    }

    /**
     * Determine if tenant resolution should be skipped for this request.
     */
    protected function shouldSkipTenantResolution(Request $request): bool
    {
        $skipPaths = [
            'health',
            'fpm-status',
            'api/sanctum/csrf-cookie',
            'api/auth/register',
            'api/auth/login',
            'api/auth/forgot-password',
            'api/auth/reset-password',
            'api/auth/verify-email',
            'api/auth/resend-verification',
            'api/v1/workspaces', // List user's workspaces
        ];

        $path = $request->path();

        foreach ($skipPaths as $skipPath) {
            if (str_starts_with($path, $skipPath)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Extract workspace ID from request.
     */
    protected function extractWorkspaceId(Request $request): ?string
    {
        // Priority 1: Header (API requests)
        if ($request->hasHeader('X-Workspace-ID')) {
            return $request->header('X-Workspace-ID');
        }

        // Priority 2: Route parameter
        $workspace = $request->route('workspace');
        if ($workspace) {
            if ($workspace instanceof \App\Models\Workspace) {
                return $workspace->id;
            }
            return $workspace;
        }

        // Priority 3: Subdomain (future)
        // $host = $request->getHost();
        // if (str_contains($host, '.caba.business')) {
        //     return explode('.', $host)[0];
        // }

        return null;
    }

    /**
     * Validate workspace exists and is active.
     */
    protected function validateWorkspace(string $workspaceId): \App\Models\Workspace
    {
        $workspace = \App\Models\Workspace::where('id', $workspaceId)
            ->where('status', '!=', 'cancelled')
            ->first();

        if (!$workspace) {
            throw new NotFoundHttpException('Workspace not found.');
        }

        if ($workspace->status !== 'active') {
            throw new AccessDeniedHttpException('Workspace is not active.');
        }

        return $workspace;
    }

    /**
     * Validate user membership in workspace.
     */
    protected function validateMembership(\App\Models\Workspace $workspace, \App\Models\User $user): \App\Models\WorkspaceMember
    {
        $membership = $workspace->members()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();

        if (!$membership) {
            throw new AccessDeniedHttpException('You are not a member of this workspace.');
        }

        return $membership;
    }

    /**
     * Return response when workspace is required but not provided.
     */
    protected function workspaceRequiredResponse(Request $request)
    {
        if ($request->expectsJson() || $request->is('api/*')) {
            return response()->json([
                'error' => [
                    'code' => 'WORKSPACE_REQUIRED',
                    'message' => 'Workspace context is required. Please provide X-Workspace-ID header or select a workspace.',
                ]
            ], 400);
        }

        // For web routes, redirect to workspace selection
        return redirect()->route('workspace.select');
    }
}