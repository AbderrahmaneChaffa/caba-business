<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\Workspace;
use App\Services\StockReport;
use App\Support\Margin;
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
                // Factures aux clients, retours deduits
                'revenue' => $this->total($workspace, 'sales', 'total_amount_dzd - returned_amount', Sale::COMMITTED),
                'receivable' => $this->total($workspace, 'sales', 'balance_due_dzd', Sale::COMMITTED, 'balance_due_dzd > 0'),
                'purchases' => $this->total($workspace, 'purchases', 'total_amount_dzd', ['ordered', 'partial', 'received']),
                'expenses' => $this->total($workspace, 'expenses', 'amount_dzd', ['approved']),
                'margin' => $user->seesCosts() ? $this->margin() : null,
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
     * @param  string  $amount  expression SQL ecrite ici, jamais une saisie
     * @param  list<string>  $statuses
     * @return array{count: int, total: string}
     */
    private function total(Workspace $workspace, string $table, string $amount, array $statuses, string $condition = 'true'): array
    {
        $row = DB::table($table)
            ->where('workspace_id', $workspace->id)
            ->whereNull('deleted_at')
            ->whereIn('status', $statuses)
            ->whereRaw($condition)
            ->selectRaw("count(*) as count, coalesce(sum({$amount}), 0) as total")
            ->first();

        return ['count' => (int) $row->count, 'total' => (string) $row->total];
    }

    /**
     * Profit brut des ventes : ce qu'elles rapportent, moins le cout de revient des pieces vendues. Les frais
     * generaux n'y sont pas. Null tant que rien n'a ete vendu.
     *
     * @return array{gross_profit: string, margin_percentage: ?string, markup_percentage: ?string}|null
     */
    private function margin(): ?array
    {
        $sales = Sale::committed()->toBase()->selectRaw('count(*) as count, coalesce(sum(revenue - returned_revenue), 0) as revenue, coalesce(sum(total_cogs - returned_cost), 0) as cost')->first();

        return $sales->count ? Margin::of($sales->revenue, $sales->cost) : null;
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
