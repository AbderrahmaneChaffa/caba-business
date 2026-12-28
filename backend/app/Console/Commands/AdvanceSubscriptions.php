<?php

namespace App\Console\Commands;

use App\Models\Subscription;
use App\Models\Workspace;
use App\Services\SubscriptionService;
use Illuminate\Console\Command;

/** Ferme les periodes finies, ouvre les suivantes et previent avant l'echeance. Peut etre relancee sans effet. */
class AdvanceSubscriptions extends Command
{
    protected $signature = 'subscriptions:advance';

    protected $description = 'Fait avancer les abonnements arrives a echeance et envoie les rappels';

    public function handle(SubscriptionService $subscriptions): int
    {
        $due = Workspace::whereIn('status', ['trial', 'active'])
            ->whereHas('subscriptions', fn ($query) => $query->whereIn('status', ['trial', 'active'])->where('ends_at', '<=', now()));
        $due->lazyById(100)->each(fn (Workspace $workspace) => rescue(fn () => $subscriptions->advance($workspace)));

        $reminders = 0;
        Subscription::with(['workspace.owner', 'plan', 'nextPlan'])->whereIn('status', ['trial', 'active'])
            ->whereBetween('ends_at', [now(), now()->addDays(max(config('billing.remind_trial_days'), config('billing.remind_paid_days')))])
            ->whereHas('workspace', fn ($query) => $query->whereIn('status', ['trial', 'active']))
            ->lazyById(100)->each(function (Subscription $subscription) use ($subscriptions, &$reminders) {
                $reminders += (int) rescue(fn () => $subscriptions->remind($subscription), false);
            });
        $this->info("Rappels envoyes : {$reminders}");

        return self::SUCCESS;
    }
}
