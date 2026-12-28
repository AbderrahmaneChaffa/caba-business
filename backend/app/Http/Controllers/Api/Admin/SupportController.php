<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use App\Models\SupportAccess;
use App\Models\Workspace;
use App\Notifications\SupportAccessRequested;
use App\Services\Notifier;
use App\Services\WorkspaceInspector;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Lecture des donnees d'un commercant pour l'aider. Il faut un motif, l'accord du commercant et moins de
 * 24 heures ; chaque lecture entre dans le journal.
 */
class SupportController extends Controller
{
    public function store(Request $request, Workspace $workspace, Notifier $notifier): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:10', 'max:500']]);

        $access = DB::transaction(function () use ($request, $workspace, $data, $notifier) {
            Workspace::whereKey($workspace->id)->lock('for no key update')->first();
            $this->closeExpired($workspace);
            if (SupportAccess::where('workspace_id', $workspace->id)->whereIn('status', ['pending', 'approved'])->exists()) {
                throw new ApiException(409, 'SUPPORT_ALREADY_REQUESTED', 'A support request is already open for this workspace.');
            }
            $access = SupportAccess::create(['workspace_id' => $workspace->id, 'requested_by' => $request->user()->id, 'reason' => $data['reason']]);
            PlatformLog::record(PlatformLog::ADMIN, 'support_requested', $access, reason: $data['reason']);
            $notifier->tell($workspace->id, 'support_requested', ['reason' => $data['reason']]);

            return $access;
        });
        $workspace->owner?->notify(new SupportAccessRequested($access));

        return response()->json(['data' => $access->refresh()->load(['requester', 'decider'])->summary()], 201);
    }

    public function show(Workspace $workspace, WorkspaceInspector $inspector): JsonResponse
    {
        $access = SupportAccess::usable()->where('workspace_id', $workspace->id)->first()
            ?? throw new ApiException(403, 'SUPPORT_NOT_APPROVED', 'The merchant has not approved support access.');
        PlatformLog::record(PlatformLog::ADMIN, 'support_viewed', $access, reason: $access->reason);

        return response()->json(['data' => [...$inspector->supportView($workspace), 'expires_at' => $access->expires_at]]);
    }

    /** Aide terminee, ou demande retiree. */
    public function destroy(Workspace $workspace): JsonResponse
    {
        $access = SupportAccess::where('workspace_id', $workspace->id)->whereIn('status', ['pending', 'approved'])->first()
            ?? throw new ApiException(404, 'NOT_FOUND', 'No open support request.');
        DB::transaction(function () use ($access) {
            $access->update(['status' => 'closed', 'expires_at' => now()]);
            PlatformLog::record(PlatformLog::ADMIN, 'support_closed', $access);
        });

        return response()->json(status: 204);
    }

    private function closeExpired(Workspace $workspace): void
    {
        SupportAccess::where('workspace_id', $workspace->id)->where('status', 'approved')->where('expires_at', '<=', now())->update(['status' => 'closed']);
    }
}
