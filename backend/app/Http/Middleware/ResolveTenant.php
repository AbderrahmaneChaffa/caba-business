<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\Workspace;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Str;

/**
 * Determine le workspace de la requete et verifie que l'utilisateur en est membre actif.
 *
 * Aucune route n'est exemptee ici : une route sans contexte de workspace ne doit pas porter ce middleware.
 * « tenant:optional » n'accepte que l'absence de workspace ; un workspace fourni est toujours verifie.
 */
class ResolveTenant
{
    public function handle(Request $request, Closure $next, string $mode = 'required')
    {
        $workspace = $this->resolveWorkspace($request);

        if (!$workspace) {
            if ($mode === 'optional') {
                return $next($request);
            }

            throw new ApiException(400, 'WORKSPACE_REQUIRED', 'Workspace context is required. Please provide X-Workspace-ID header or select a workspace.');
        }

        $user = $request->user();

        // L'appartenance est verifiee avant l'etat du workspace : un non-membre n'apprend rien sur celui-ci
        $membership = $user
            ? $workspace->members()->where('user_id', $user->id)->where('status', 'active')->with('role')->first()
            : null;

        if (!$membership) {
            throw new ApiException(403, 'ACCESS_DENIED', 'You are not a member of this workspace.');
        }

        $this->ensureUsable($workspace);

        $user->currentWorkspaceMembership = $membership;
        $user->currentWorkspace = $workspace;

        App::instance('current_workspace_id', $workspace->id);
        App::instance('current_workspace', $workspace);
        config(['workspace.id' => $workspace->id]);

        $response = $next($request);
        $response->headers->set('X-Workspace-ID', $workspace->id);

        return $response;
    }

    /**
     * L'URL fait autorite. Un en-tete qui designe un autre workspace est une erreur du client, jamais ignoree.
     */
    protected function resolveWorkspace(Request $request): ?Workspace
    {
        $fromRoute = $request->route('workspace');
        $fromHeader = $request->header('X-Workspace-ID');

        if ($fromRoute instanceof Workspace) {
            if ($fromHeader && $fromHeader !== $fromRoute->id) {
                throw new ApiException(400, 'WORKSPACE_MISMATCH', 'X-Workspace-ID header does not match the requested workspace.');
            }

            return $fromRoute;
        }

        if (!$fromHeader) {
            return null;
        }

        $workspace = Str::isUuid($fromHeader) ? Workspace::find($fromHeader) : null;

        return $workspace ?? throw new ApiException(404, 'NOT_FOUND', 'Workspace not found.');
    }

    protected function ensureUsable(Workspace $workspace): void
    {
        if ($workspace->isUsable()) {
            return;
        }

        throw match ($workspace->status) {
            'trial' => new ApiException(403, 'TRIAL_EXPIRED', 'The trial period of this workspace has ended.'),
            'suspended' => new ApiException(403, 'WORKSPACE_SUSPENDED', 'This workspace is suspended.'),
            default => new ApiException(403, 'WORKSPACE_INACTIVE', 'Workspace is not active.'),
        };
    }
}
