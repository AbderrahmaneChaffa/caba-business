<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Workspace;
use App\Services\StockReport;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Lecture seule. Les compteurs valent zero tant qu'aucune operation n'est enregistree ; rien n'est estime.
 */
class DashboardController extends Controller
{
    public function __construct(private readonly StockReport $stock)
    {
    }

    public function show(Request $request, Workspace $workspace): JsonResponse
    {
        $user = $request->user();
        $subscription = $workspace->currentSubscription()->with('plan')->first();

        return response()->json([
            'currency' => 'DZD',
            'overview' => [
                'revenue' => $this->total($workspace, 'sales', 'total_amount_dzd', ['confirmed', 'partial', 'delivered']),
                'purchases' => $this->total($workspace, 'purchases', 'total_amount_dzd', ['ordered', 'partial', 'received']),
                'expenses' => $this->total($workspace, 'expenses', 'amount_dzd', ['approved']),
                // La marge depend du cout de revient, calcule par le futur module Rentabilite
                'margin' => null,
            ],
            'stock' => $user->currentWorkspaceMembership->role->hasPermissionTo('view_low_stock_alerts') ? [
                'low' => $this->stock->lowCount(),
                'value' => $user->seesCosts() ? $this->stock->valuation()['total_dzd'] : null,
            ] : null,
            'subscription' => $subscription ? [
                'plan' => $subscription->plan->name,
                'status' => $subscription->status,
                'trial_ends_at' => $subscription->trial_ends_at,
            ] : null,
            'recent_activity' => $this->recentActivity($workspace),
        ]);
    }

    /**
     * @param  list<string>  $statuses
     * @return array{count: int, total: string}
     */
    private function total(Workspace $workspace, string $table, string $column, array $statuses): array
    {
        $row = DB::table($table)
            ->where('workspace_id', $workspace->id)
            ->whereNull('deleted_at')
            ->whereIn('status', $statuses)
            ->selectRaw("count(*) as count, coalesce(sum({$column}), 0) as total")
            ->first();

        return ['count' => (int) $row->count, 'total' => (string) $row->total];
    }

    /**
     * Evenements reellement enregistres pour ce workspace, du plus recent au plus ancien.
     *
     * @return list<array{type: string, label: string|null, at: mixed}>
     */
    private function recentActivity(Workspace $workspace): array
    {
        $members = $workspace->members()->with('user')->whereNotNull('joined_at')->latest('joined_at')->limit(10)->get()
            ->map(fn ($m) => ['type' => 'member_joined', 'label' => $m->user?->name, 'at' => $m->joined_at]);

        $subscriptions = $workspace->subscriptions()->with('plan')->latest('starts_at')->limit(10)->get()
            ->map(fn ($s) => [
                'type' => $s->trial_ends_at ? 'trial_started' : 'subscription_started',
                'label' => $s->plan->name,
                'at' => $s->starts_at,
            ]);

        return collect([['type' => 'workspace_created', 'label' => $workspace->name, 'at' => $workspace->created_at]])
            ->concat($members)
            ->concat($subscriptions)
            ->sortByDesc('at')
            ->take(10)
            ->values()
            ->all();
    }
}
