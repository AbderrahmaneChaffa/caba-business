<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\PaymentProof;
use App\Models\PlatformLog;
use App\Models\User;
use App\Models\Workspace;
use App\Support\WeeklyCount;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/** Chiffres de la plateforme. Aucun ne vient des achats, des ventes ou des depenses des commercants. */
class OverviewController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $users = User::toBase()->selectRaw('count(*) total, count(email_verified_at) verified, count(*) filter (where not is_active) suspended, count(*) filter (where account = \'customer\') customers')
            ->selectRaw('count(*) filter (where last_login_at > ?) active', [now()->subDays(30)])
            ->selectRaw('count(*) filter (where created_at > ?) recent', [now()->subDays(30)])->first();
        $statuses = Workspace::toBase()->selectRaw('status, count(*) total')->groupBy('status')->pluck('total', 'status');
        $subscriptions = $this->currentSubscriptions();
        $payments = PaymentProof::withoutGlobalScope('workspace')->toBase();

        return response()->json(['data' => [
            'users' => array_map('intval', (array) $users),
            'workspaces' => [
                'total' => (int) $statuses->sum(),
                'by_status' => collect(['active', 'trial', 'suspended', 'cancelled'])->mapWithKeys(fn (string $status) => [$status => (int) ($statuses[$status] ?? 0)]),
                'recent' => Workspace::where('created_at', '>', now()->subDays(30))->count(),
            ],
            'subscriptions' => [
                'by_plan' => $subscriptions,
                // Ce que rapporteraient les abonnements actifs, a cote de ce qui a vraiment ete recu
                'expected_monthly' => $this->expectedMonthly(),
                'received_month' => $payments->clone()->where('status', 'approved')->where('reviewed_at', '>=', now()->startOfMonth())->selectRaw('coalesce(sum(received_amount), 0)::numeric(18, 2) as total')->value('total'),
                'payments_waiting' => $payments->clone()->where('status', 'pending')->whereNotNull('file_path')->count(),
                'unpaid' => DB::table('subscriptions')->where('status', 'past_due')->count(),
                'trials_ending' => DB::table('subscriptions')->where('status', 'trial')->whereBetween('ends_at', [now(), now()->addDays(7)])->count(),
            ],
            'growth' => $this->growth(),
            'alerts' => [
                'failed_logins' => $this->logged(PlatformLog::SECURITY, 'login_failed'),
                'errors' => $this->logged(PlatformLog::SYSTEM, 'exception'),
                'failed_jobs' => DB::table('failed_jobs')->count(),
            ],
        ]]);
    }

    /** Abonnement en cours de chaque espace, par offre. @return list<array<string, mixed>> */
    private function currentSubscriptions(): array
    {
        return DB::table('plans')
            ->leftJoin('subscriptions', fn ($join) => $join->on('subscriptions.plan_id', 'plans.id')->whereIn('subscriptions.status', ['active', 'trial']))
            ->groupBy('plans.id', 'plans.name', 'plans.slug', 'plans.sort_order')->orderBy('plans.sort_order')
            ->get(['plans.name', 'plans.slug', DB::raw("count(subscriptions.id) filter (where subscriptions.status = 'active') as active"), DB::raw("count(subscriptions.id) filter (where subscriptions.status = 'trial') as trial")])
            ->map(fn (object $row) => ['name' => $row->name, 'slug' => $row->slug, 'active' => (int) $row->active, 'trial' => (int) $row->trial])
            ->all();
    }

    private function expectedMonthly(): string
    {
        return DB::table('subscriptions')->where('status', 'active')
            ->selectRaw("coalesce(sum(case when billing_cycle = 'yearly' then amount / 12 else amount end), 0)::numeric(18, 2) as total")->value('total');
    }

    /** Comptes et espaces crees chaque semaine, les semaines vides comprises. @return list<array<string, mixed>> */
    private function growth(): array
    {
        $users = WeeklyCount::of(DB::table('users'));
        $workspaces = WeeklyCount::of(DB::table('workspaces'));

        return array_map(fn (string $week) => ['week' => $week, 'users' => $users[$week], 'workspaces' => $workspaces[$week]], array_keys($users));
    }

    private function logged(string $category, string $event): int
    {
        return PlatformLog::where(['category' => $category, 'event' => $event])->where('created_at', '>', now()->subDay())->count();
    }
}
