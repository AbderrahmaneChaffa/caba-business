<?php

namespace App\Services;

use App\Demo\DemoAccounts;
use App\Models\Notice;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Models\WorkspaceSetting;
use App\Notifications\DailySummary;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\DB;

/**
 * Verification du matin : clients en retard, achats attendus et non recus, produits sous leur seuil.
 *
 * Une alerte part quand quelque chose de nouveau s'y ajoute, puis une fois par semaine tant qu'elle dure.
 * Rien n'est envoye aux clients : le commercant choisit qui relancer, et comment.
 */
class DailyAlerts
{
    public const FROM_HOUR = 8;

    private const REPEAT_DAYS = 7;

    public function __construct(private readonly Notifier $notifier, private readonly StockReport $stock)
    {
    }

    /** Une fois par jour et par espace, a partir de huit heures chez lui. Relancee, elle ne fait rien. */
    public function run(Workspace $workspace): void
    {
        $now = now($workspace->timezone);
        if ($now->hour < self::FROM_HOUR || $workspace->access() !== 'full') {
            return;
        }
        $isFirst = $this->inside($workspace, fn () => DB::transaction(fn () => $this->check($workspace, $now->toDateString())));

        if ($isFirst) {
            $this->emailSummaries($workspace);
        }
    }

    private function check(Workspace $workspace, string $today): bool
    {
        WorkspaceSetting::firstOrCreate(['workspace_id' => $workspace->id]);
        $settings = WorkspaceSetting::where('workspace_id', $workspace->id)->lockForUpdate()->first();
        $state = $settings->alert_state ?? [];
        if (($state['checked_on'] ?? null) === $today) {
            return false;
        }
        $alerts = [
            'late_customers' => $this->lateCustomers($today),
            'late_purchases' => $this->latePurchases($today),
            'low_stock' => $this->lowStock(),
        ];
        foreach ($alerts as $event => [$ids, $facts]) {
            $known = $state[$event] ?? ['ids' => [], 'told_on' => null];
            $new = array_values(array_diff($ids, $known['ids']));
            $isStale = !$known['told_on'] || Carbon::parse($known['told_on'])->addDays(self::REPEAT_DAYS)->lte($today);

            if ($ids && ($new || $isStale)) {
                $this->notifier->tell($workspace->id, $event, [...$facts, 'count' => count($ids), 'new' => count($new)]);
                $known['told_on'] = $today;
            }
            $state[$event] = ['ids' => $ids, 'told_on' => $ids ? $known['told_on'] : null];
        }
        $settings->update(['alert_state' => [...$state, 'checked_on' => $today]]);

        return true;
    }

    /** @return array{list<string>, array<string, mixed>} ventes dont l'echeance est passee, et ce qu'elles representent */
    private function lateCustomers(string $today): array
    {
        $sales = Sale::committed()->with('customer:id,name')->whereNotNull('customer_id')
            ->where('balance_due_dzd', '>', 0)->where('due_date', '<', $today)
            ->orderByDesc('balance_due_dzd')->orderBy('id')->get(['id', 'customer_id', 'balance_due_dzd']);
        $total = Sale::whereKey($sales->modelKeys())->sum('balance_due_dzd');

        return [$sales->modelKeys(), ['total' => (string) $total, 'names' => $this->some($sales->pluck('customer.name'))]];
    }

    /** @return array{list<string>, array<string, mixed>} */
    private function latePurchases(string $today): array
    {
        $purchases = Purchase::with('supplier:id,name')->whereIn('status', ['ordered', 'partial'])->where('expected_date', '<', $today)
            ->orderBy('expected_date')->orderBy('id')->get(['id', 'code', 'supplier_id']);

        return [$purchases->modelKeys(), ['names' => $this->some($purchases->map(fn (Purchase $purchase) => "{$purchase->code} ({$purchase->supplier->name})"))]];
    }

    /** @return array{list<string>, array<string, mixed>} */
    private function lowStock(): array
    {
        $products = $this->stock->levels()->tap(fn ($query) => $this->stock->inState($query, 'low'))->orderBy('products.name')->orderBy('products.id')->get();

        return [$products->modelKeys(), ['names' => $this->some($products->pluck('name'))]];
    }

    /** @return list<string> */
    private function some(Collection $names): array
    {
        return $names->unique()->take(3)->values()->all();
    }

    /** Un seul e-mail par personne et par jour, avec tout ce qu'elle a demande a recevoir ainsi. */
    private function emailSummaries(Workspace $workspace): void
    {
        $pending = Notice::withoutGlobalScope('workspace')->where('workspace_id', $workspace->id)
            ->where('by_email', true)->whereNull('emailed_at')->where('created_at', '>', now()->subDays(2))->orderBy('created_at')->get();

        foreach ($pending->groupBy('user_id') as $userId => $notices) {
            $member = WorkspaceMember::with(['user', 'role'])->where('workspace_id', $workspace->id)->where('user_id', $userId)->where('status', 'active')->first();
            $readable = $member ? $notices->whereIn('type', Notice::eventsFor($member->role)) : collect();

            if ($readable->isNotEmpty() && $this->hasMailbox($member->user)) {
                $member->user->notify(new DailySummary($workspace, $readable->map->only(['type', 'data'])->values()->all()));
            }
            Notice::withoutGlobalScope('workspace')->whereKey($notices->modelKeys())->update(['emailed_at' => now()]);
        }
    }

    /** Aucune boite aux lettres n'existe pour les comptes de demonstration. */
    private function hasMailbox(User $user): bool
    {
        return $user->is_active && $user->hasVerifiedEmail() && !str_ends_with($user->email, '@' . DemoAccounts::DOMAIN);
    }

    private function inside(Workspace $workspace, Closure $work): mixed
    {
        App::instance('current_workspace_id', $workspace->id);
        App::instance('current_workspace', $workspace);
        try {
            return $work();
        } finally {
            App::forgetInstance('current_workspace_id');
            App::forgetInstance('current_workspace');
        }
    }
}
