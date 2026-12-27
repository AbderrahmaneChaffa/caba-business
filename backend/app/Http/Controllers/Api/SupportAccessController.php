<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use App\Models\SupportAccess;
use App\Models\Workspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Le commercant accepte, refuse ou arrete la lecture de ses donnees par le support. */
class SupportAccessController extends Controller
{
    public function index(Workspace $workspace): JsonResponse
    {
        $accesses = SupportAccess::with(['requester', 'decider'])->where('workspace_id', $workspace->id)->latest()->limit(20)->get();

        return response()->json(['data' => $accesses->map->summary()]);
    }

    public function update(Request $request, Workspace $workspace, SupportAccess $access): JsonResponse
    {
        $decision = $request->validate(['status' => ['required', 'in:approved,refused,closed']])['status'];
        if ($access->workspace_id !== $workspace->id) {
            throw new ApiException(404, 'NOT_FOUND', 'Support request not found.');
        }

        DB::transaction(function () use ($request, $access, $decision) {
            $access = SupportAccess::whereKey($access->id)->lock('for update')->first();
            $expected = $decision === 'closed' ? 'approved' : 'pending';
            if ($access->state() !== $expected) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This support request cannot be changed any more.');
            }
            $access->update(match ($decision) {
                'closed' => ['status' => 'closed', 'expires_at' => now()],
                default => [
                    'status' => $decision,
                    'decided_by' => $request->user()->id,
                    'decided_at' => now(),
                    'expires_at' => $decision === 'approved' ? now()->addHours(SupportAccess::HOURS) : null,
                ],
            });
            PlatformLog::record(PlatformLog::SECURITY, "support_{$decision}", $access);
        });

        return $this->index($workspace);
    }
}
