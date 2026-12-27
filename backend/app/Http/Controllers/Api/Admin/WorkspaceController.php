<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PlatformLog;
use App\Models\Subscription;
use App\Models\SupportAccess;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Services\WorkspaceInspector;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/** Espaces des commercants : qui, quelle offre, combien. Leurs donnees commerciales passent par SupportController. */
class WorkspaceController extends Controller
{
    public function __construct(private readonly WorkspaceInspector $inspector)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,trial,suspended,cancelled'],
            'plan' => ['sometimes', 'string', 'max:50'],
        ]);
        $query = Workspace::with(['owner', 'currentSubscription.plan'])
            ->withCount(['members as members_count' => fn ($members) => $members->where('status', 'active')])
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['plan'] ?? null, fn ($query, $plan) => $query->whereHas('currentSubscription.plan', fn ($plans) => $plans->where('slug', $plan)));
        if (isset($data['search'])) {
            $pattern = '%' . addcslashes($data['search'], '%_\\') . '%';
            $query->where(fn ($query) => $query->where('name', 'ilike', $pattern)
                ->orWhereHas('owner', fn ($owner) => $owner->where('email', 'ilike', $pattern)->orWhere('name', 'ilike', $pattern)));
        }
        $page = $query->latest()->orderBy('id')->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map($this->format(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    public function show(Workspace $workspace): JsonResponse
    {
        $workspace->load(['owner', 'currentSubscription.plan', 'members.user', 'members.role']);
        $access = SupportAccess::with(['requester', 'decider'])->where('workspace_id', $workspace->id)->latest()->limit(10)->get();
        $logs = PlatformLog::with('user')->where('workspace_id', $workspace->id)->latest('created_at')->limit(20)->get();

        return response()->json(['data' => [
            ...$this->format($workspace),
            'usage' => $this->inspector->usage($workspace),
            'last_activity_at' => DB::table('audit_logs')->where('workspace_id', $workspace->id)->max('created_at'),
            'members' => $workspace->members->sortByDesc('role.level')->values()->map(fn (WorkspaceMember $member) => [
                'id' => $member->user->id,
                'name' => $member->user->name,
                'email' => $member->user->email,
                'role' => $member->role?->name,
                'status' => $member->status,
            ]),
            'subscriptions' => $workspace->subscriptions()->with(['plan', 'workspace.owner'])->latest('starts_at')->get()->map(SubscriptionController::format(...)),
            'support' => $access->map->summary(),
            'logs' => $logs->map(LogController::format(...)),
        ]]);
    }

    /**
     * Suspendre ou desactiver bloque l'acces de tous les membres, sans rien supprimer. Reactiver rend
     * l'espace tel qu'il etait : en essai si sa periode d'essai n'est pas finie, sinon actif.
     */
    public function updateStatus(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:active,suspended,cancelled'], 'reason' => ['required', 'string', 'max:500']]);

        DB::transaction(function () use ($workspace, $data) {
            $workspace = Workspace::whereKey($workspace->id)->lock('for no key update')->firstOrFail();
            $before = $workspace->status;
            $isOpen = in_array($before, ['active', 'trial'], true);
            if ($before === $data['status'] || ($isOpen && $data['status'] === 'active')) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'The workspace already has this status.');
            }
            $onTrial = $workspace->currentSubscription?->status === 'trial';
            $after = $data['status'] === 'active' && $onTrial ? 'trial' : $data['status'];
            $workspace->update(['status' => $after]);
            PlatformLog::record(
                PlatformLog::ADMIN,
                match ($data['status']) {
                    'active' => 'workspace_reactivated',
                    'suspended' => 'workspace_suspended',
                    default => 'workspace_deactivated',
                },
                $workspace,
                ['from' => $before, 'to' => $after],
                $data['reason'],
            );
        });

        return $this->show($workspace->refresh());
    }

    /** @return array<string, mixed> */
    private function format(Workspace $workspace): array
    {
        /** @var Subscription|null $subscription */
        $subscription = $workspace->currentSubscription;

        return [
            'id' => $workspace->id,
            'name' => $workspace->name,
            'status' => $workspace->status,
            'owner' => $workspace->owner?->only(['id', 'name', 'email']),
            'plan' => $subscription?->plan->only(['slug', 'name']),
            'subscription_status' => $subscription?->status,
            'ends_at' => $subscription?->ends_at,
            'members_count' => (int) ($workspace->members_count ?? $workspace->members()->where('status', 'active')->count()),
            'created_at' => $workspace->created_at,
        ];
    }
}
