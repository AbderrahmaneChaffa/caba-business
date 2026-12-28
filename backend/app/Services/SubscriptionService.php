<?php

namespace App\Services;

use App\Billing\PaymentProvider;
use App\Billing\Quote;
use App\Demo\DemoAccounts;
use App\Exceptions\ApiException;
use App\Models\PaymentProof;
use App\Models\Plan;
use App\Models\PlatformLog;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\SubscriptionNotice;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Vie d'un abonnement : choix d'une offre, paiement, periodes, fin.
 *
 * Une offre plus chere commence des la validation du paiement, et les jours deja payes sont deduits.
 * Une offre moins chere, ou la meme, prend la suite de la periode payee. Rien n'est jamais efface.
 */
class SubscriptionService
{
    public const DISK = 'private';

    public function __construct(private readonly PlanLimits $limits, private readonly PaymentProvider $provider, private readonly Notifier $notifier)
    {
    }

    // ------------------------------------------------------------------
    // Calcul
    // ------------------------------------------------------------------

    public function quote(Workspace $workspace, Plan $plan, string $cycle): Quote
    {
        $current = $workspace->currentSubscription;
        $now = CarbonImmutable::now();
        $price = $plan->price($cycle);
        $paidUntil = $this->paidUntil($workspace);

        if ($paidUntil && $plan->price('monthly')->isLessThanOrEqualTo($current->plan->price('monthly'))) {
            return new Quote(false, $paidUntil, $this->after($paidUntil, $cycle), $price, BigDecimal::zero());
        }

        $endsAt = $this->after($now, $cycle);
        $credit = $this->unusedValue($workspace, $now);
        if ($credit->isGreaterThan($price)) {
            // Le trop-paye n'est pas perdu : il allonge la nouvelle periode
            $seconds = $credit->multipliedBy((int) $now->diffInSeconds($endsAt))->dividedBy($price, 0, RoundingMode::Down)->toInt();

            return new Quote(true, $now, $now->addSeconds($seconds), $credit, $credit);
        }
        // Les jours d'essai restants s'ajoutent a la premiere periode payee
        if ($current?->status === 'trial' && $current->ends_at?->isFuture()) {
            $endsAt = $endsAt->addSeconds((int) $now->diffInSeconds($current->ends_at));
        }

        return new Quote(true, $now, $endsAt, $price, $credit);
    }

    /** Fin de ce qui est deja paye, periodes achetees d'avance comprises. Null sans periode payee en cours. */
    public function paidUntil(Workspace $workspace): ?CarbonImmutable
    {
        $current = $workspace->currentSubscription;
        if ($current?->status !== 'active' || !$current->ends_at || $current->plan->isFree()) {
            return null;
        }
        $bought = $this->paymentsOf($workspace)->running()->max('period_ends_at');

        return $bought ? $current->ends_at->max(CarbonImmutable::parse($bought)) : $current->ends_at;
    }

    /** Part non utilisee des periodes payees, au dinar superieur. Une offre accordee sans paiement ne vaut rien ici. */
    private function unusedValue(Workspace $workspace, CarbonImmutable $now): BigDecimal
    {
        return $this->paymentsOf($workspace)->running()->get()->reduce(function (BigDecimal $sum, PaymentProof $payment) use ($now) {
            $total = (int) $payment->period_starts_at->diffInSeconds($payment->period_ends_at);
            $left = (int) $now->max($payment->period_starts_at)->diffInSeconds($payment->period_ends_at);

            return $sum->plus(BigDecimal::of($payment->price)->multipliedBy($left)->dividedBy($total, 0, RoundingMode::Up));
        }, BigDecimal::zero());
    }

    private function after(CarbonImmutable $start, string $cycle): CarbonImmutable
    {
        return $cycle === 'yearly' ? $start->addYearNoOverflow() : $start->addMonthNoOverflow();
    }

    // ------------------------------------------------------------------
    // Demandes du commercant
    // ------------------------------------------------------------------

    /** Prepare le paiement d'une offre. Une demande precedente sans justificatif est remplacee. */
    public function requestPayment(Workspace $workspace, User $by, ?Plan $plan, ?string $cycle): PaymentProof
    {
        return DB::transaction(function () use ($workspace, $by, $plan, $cycle) {
            $workspace = $this->limits->lock($workspace->id);
            $current = $workspace->currentSubscription;
            $plan ??= $current?->nextPlan ?? $current?->plan;
            $cycle ??= $current?->next_billing_cycle ?? $current?->billing_cycle ?? 'monthly';

            if (!$plan || $plan->isFree()) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'Nothing has to be paid for this plan.');
            }
            // Une offre retiree de la vente se renouvelle, mais ne se choisit plus
            if (!$plan->is_active && $plan->id !== $current?->plan_id) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This plan is no longer sold.');
            }
            $this->ensureTeamFits($workspace, $plan);

            $open = $this->paymentsOf($workspace)->whereIn('status', PaymentProof::OPEN)->get();
            if ($open->contains(fn (PaymentProof $payment) => $payment->state() === 'in_review')) {
                throw new ApiException(409, 'PAYMENT_IN_REVIEW', 'A payment proof is already being reviewed.');
            }
            $open->each->update(['status' => 'cancelled']);

            $quote = $this->quote($workspace, $plan, $cycle);
            $payment = PaymentProof::create([
                'workspace_id' => $workspace->id,
                'subscription_id' => $current?->id,
                'plan_id' => $plan->id,
                'from_plan_id' => $current?->plan_id,
                'billing_cycle' => $cycle,
                'number' => 'CB-' . Str::upper(Str::random(8)),
                'provider' => $this->provider->key(),
                'uploaded_by' => $by->id,
                'price' => $quote->price,
                'credit' => $quote->credit,
                'amount' => $quote->amount(),
                'currency' => $plan->currency,
                'status' => 'pending',
            ])->refresh();

            // Les jours deja payes couvrent tout : il n'y a pas de virement a attendre
            if ($quote->amount()->isZero()) {
                $this->settle($workspace, $payment, ['received_amount' => 0]);
            }

            return $payment;
        });
    }

    /** @param  array{reference?: string|null, paid_on?: string|null}  $details */
    public function attachProof(PaymentProof $payment, User $by, UploadedFile $file, array $details): PaymentProof
    {
        $path = Storage::disk(self::DISK)->putFileAs("workspaces/{$payment->workspace_id}/payments", $file, Str::uuid() . '.' . $file->extension());
        abort_if($path === false, 500, 'The file could not be stored.');

        try {
            return DB::transaction(function () use ($payment, $by, $file, $details, $path) {
                $payment = $this->lockPayment($payment);
                if (!in_array($payment->status, PaymentProof::OPEN, true)) {
                    throw new ApiException(409, 'INVALID_TRANSITION', 'This payment is closed.');
                }
                $payment->update([
                    'reference' => $details['reference'] ?? null,
                    'paid_on' => $details['paid_on'] ?? null,
                    'uploaded_by' => $by->id,
                    'file_path' => $path,
                    'file_name' => Str::limit(basename($file->getClientOriginalName()), 180, ''),
                    'mime_type' => $file->getMimeType(),
                    'file_size' => $file->getSize(),
                    'status' => 'pending',
                    // Le fichier remplace reste conserve : l'administration a pu decider en le lisant
                    'metadata' => [...$payment->metadata ?? [], 'previous' => array_values(array_filter([...$payment->metadata['previous'] ?? [], $payment->file_path]))],
                ]);

                return $payment;
            });
        } catch (Throwable $error) {
            Storage::disk(self::DISK)->delete($path);

            throw $error;
        }
    }

    public function cancelPayment(PaymentProof $payment): void
    {
        DB::transaction(function () use ($payment) {
            $payment = $this->lockPayment($payment);
            if (!in_array($payment->status, PaymentProof::OPEN, true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This payment is closed.');
            }
            $payment->update(['status' => 'cancelled']);
        });
    }

    /**
     * Offre moins chere, autre periode de facturation ou arret (offre gratuite), a la fin de la periode
     * en cours. Un espace deja en lecture seule passe tout de suite a l'offre gratuite.
     */
    public function scheduleChange(Workspace $workspace, Plan $plan, ?string $cycle): void
    {
        DB::transaction(function () use ($workspace, $plan, $cycle) {
            $workspace = $this->limits->lock($workspace->id);
            $current = $workspace->currentSubscription;
            $cycle ??= $current?->billing_cycle ?? 'monthly';
            $isSame = $current?->plan_id === $plan->id && ($plan->isFree() || $current->billing_cycle === $cycle);
            $isPossible = $current && match ($current->status) {
                'active' => !$current->plan->isFree() && $plan->price('monthly')->isLessThanOrEqualTo($current->plan->price('monthly')),
                // Pendant et apres l'essai, une offre payante passe par un paiement
                default => $plan->isFree(),
            };
            if (!$isPossible || $isSame || !$plan->is_active) {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This change goes through a payment, or changes nothing.');
            }
            $this->ensureTeamFits($workspace, $plan);

            $this->paymentsOf($workspace)->whereIn('status', PaymentProof::OPEN)->get()
                ->filter(fn (PaymentProof $payment) => $payment->state() !== 'in_review')->each->update(['status' => 'cancelled']);

            in_array($current->status, ['expired', 'past_due'], true)
                ? $this->openFreePlan($workspace, $plan)
                : $current->update(['next_plan_id' => $plan->id, 'next_billing_cycle' => $cycle]);
        });
    }

    public function keepCurrentPlan(Workspace $workspace): void
    {
        $workspace->currentSubscription?->update(['next_plan_id' => null, 'next_billing_cycle' => null]);
    }

    /** Les pieces gardees n'ont pas de limite retroactive ; les personnes, si : elles auraient toutes acces. */
    private function ensureTeamFits(Workspace $workspace, Plan $plan): void
    {
        [$members, $maximum] = [$this->members($workspace), $plan->getLimit('max_users')];
        if ($maximum !== null && $members > $maximum) {
            throw new ApiException(400, 'PLAN_TOO_SMALL', "This plan allows {$maximum} people and the workspace has {$members}.", ['used' => $members, 'maximum' => $maximum]);
        }
    }

    private function members(Workspace $workspace): int
    {
        return $workspace->members()->where('status', 'active')->count();
    }

    // ------------------------------------------------------------------
    // Decisions de l'administration
    // ------------------------------------------------------------------

    public function approve(PaymentProof $payment, User $admin, string $received, ?string $note): PaymentProof
    {
        $payment = DB::transaction(function () use ($payment, $admin, $received, $note) {
            $workspace = $this->limits->lock($payment->workspace_id);
            $payment = $this->lockPayment($payment);
            if ($payment->status !== 'pending') {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This payment has already been decided.');
            }
            // Sans justificatif, la raison de l'accepter doit etre ecrite
            if ($this->provider->needsProof() && !$payment->file_path && !$note) {
                throw new ApiException(422, 'PROOF_REQUIRED', 'Explain why this payment is accepted without a proof.');
            }
            $this->settle($workspace, $payment, ['reviewed_by' => $admin->id, 'received_amount' => $received]);
            PlatformLog::record(PlatformLog::ADMIN, 'payment_approved', $payment, [
                'plan' => $payment->plan->slug, 'billing_cycle' => $payment->billing_cycle, 'amount' => $payment->amount, 'received' => $received,
            ], $note);

            return $payment;
        });
        $this->tell($payment->workspace, 'payment_approved', ['plan' => $payment->plan->name, 'date' => $payment->period_ends_at]);

        return $payment;
    }

    public function reject(PaymentProof $payment, User $admin, string $reason): PaymentProof
    {
        $payment = DB::transaction(function () use ($payment, $admin, $reason) {
            $payment = $this->lockPayment($payment);
            if ($payment->status !== 'pending') {
                throw new ApiException(409, 'INVALID_TRANSITION', 'This payment has already been decided.');
            }
            $payment->update(['status' => 'rejected', 'reviewed_by' => $admin->id, 'reviewed_at' => now(), 'rejection_reason' => $reason]);
            PlatformLog::record(PlatformLog::ADMIN, 'payment_rejected', $payment, ['plan' => $payment->plan->slug, 'amount' => $payment->amount], $reason);

            return $payment;
        });
        $this->tell($payment->workspace, 'payment_rejected', ['reason' => $reason]);

        return $payment;
    }

    /** Le paiement est acquis : sa periode est fixee aujourd'hui, et ce qu'elle remplace ne compte plus. @param  array<string, mixed>  $decision */
    private function settle(Workspace $workspace, PaymentProof $payment, array $decision): void
    {
        $quote = $this->quote($workspace, $payment->plan, $payment->billing_cycle);
        if ($quote->immediate) {
            $this->paymentsOf($workspace)->running()->get()->each->update(['credited_at' => now()]);
        }
        $payment->update([
            ...$decision,
            'status' => 'approved',
            'reviewed_at' => now(),
            'rejection_reason' => null,
            'period_starts_at' => $quote->startsAt,
            'period_ends_at' => $quote->endsAt,
        ]);

        $workspace->currentSubscription?->update(['next_plan_id' => null, 'next_billing_cycle' => null]);
        if ($quote->startsAt->isFuture()) {
            return;
        }
        $this->openPaidPeriod($workspace, $payment);
    }

    private function openPaidPeriod(Workspace $workspace, PaymentProof $payment): void
    {
        $this->open($workspace, [
            'plan_id' => $payment->plan_id,
            'billing_cycle' => $payment->billing_cycle,
            // Prix d'une periode normale : un trop-paye reporte a pu l'allonger
            'amount' => BigDecimal::min($payment->price, $payment->plan->price($payment->billing_cycle)),
            'starts_at' => $payment->period_starts_at,
            'ends_at' => $payment->period_ends_at,
        ]);
        $payment->update(['subscription_id' => $workspace->currentSubscription->id]);
    }

    private function openFreePlan(Workspace $workspace, Plan $plan): void
    {
        $this->open($workspace, ['plan_id' => $plan->id, 'billing_cycle' => 'monthly', 'amount' => 0, 'starts_at' => now(), 'ends_at' => null, 'next_plan_id' => null, 'next_billing_cycle' => null]);
    }

    /** @param  array<string, mixed>  $period */
    private function open(Workspace $workspace, array $period): void
    {
        $subscription = $workspace->currentSubscription ?? $workspace->subscriptions()->make(['currency' => 'DZD']);
        $subscription->fill([...$period, 'status' => 'active', 'trial_ends_at' => null, 'cancelled_at' => null, 'cancel_reason' => null])->save();
        $workspace->unsetRelation('currentSubscription');

        // Un espace suspendu le reste : seule l'administration le rouvre
        if (in_array($workspace->status, ['trial', 'active'], true)) {
            $workspace->update(['status' => 'active', 'trial_ends_at' => null]);
        }
    }

    // ------------------------------------------------------------------
    // Fin d'une periode
    // ------------------------------------------------------------------

    /**
     * Fait passer l'abonnement a l'etape suivante quand sa periode est finie. Appele a chaque requete de
     * l'espace et toutes les heures : un planificateur arrete ne laisse personne travailler sans payer.
     */
    public function advance(Workspace $workspace): void
    {
        if (!$this->nextStep($workspace)) {
            return;
        }
        $notice = DB::transaction(function () use ($workspace) {
            $locked = $this->limits->lock($workspace->id);
            $step = $this->nextStep($locked);
            if ($step instanceof PaymentProof) {
                $this->openPaidPeriod($locked, $step);
            } elseif ($step instanceof Plan) {
                $this->openFreePlan($locked, $step);
            } elseif ($step) {
                $locked->currentSubscription->update(['status' => $step, 'next_plan_id' => null, 'next_billing_cycle' => null]);

                return $step;
            }

            return null;
        });
        $workspace->unsetRelation('currentSubscription')->refresh();
        if ($notice) {
            $this->tell($workspace, $notice === 'expired' ? 'trial_ended' : 'past_due');
        }
    }

    /** Periode suivante deja payee, offre gratuite demandee, ou fin de l'acces complet. Null : rien ne change. */
    private function nextStep(Workspace $workspace): PaymentProof|Plan|string|null
    {
        $current = $workspace->currentSubscription;
        if (!$current || !in_array($current->status, ['trial', 'active'], true)) {
            return null;
        }
        $isTrial = $current->status === 'trial';
        $endsAt = $isTrial && $workspace->trial_ends_at ? $workspace->trial_ends_at->toImmutable()->min($current->ends_at ?? $workspace->trial_ends_at) : $current->ends_at;
        if (!$endsAt?->isPast() || (!$isTrial && $current->plan->isFree())) {
            return null;
        }
        if ($paid = $this->paymentsOf($workspace)->running()->where('period_starts_at', '<=', now())->orderBy('period_starts_at')->first()) {
            return $paid;
        }
        $next = $current->nextPlan;
        if ($next?->isFree() && $this->members($workspace) <= ($next->getLimit('max_users') ?? PHP_INT_MAX)) {
            return $next;
        }

        return match (true) {
            $isTrial => 'expired',
            $current->graceEndsAt()->isPast() => 'past_due',
            default => null,
        };
    }

    /** Un seul rappel par echeance, et aucun si la suite est deja reglee. */
    public function remind(Subscription $subscription): bool
    {
        $workspace = $subscription->workspace;
        $isTrial = $subscription->status === 'trial';
        $days = config($isTrial ? 'billing.remind_trial_days' : 'billing.remind_paid_days');
        $deadline = $subscription->ends_at?->toDateString();
        if (!$deadline || $subscription->ends_at->isPast() || $subscription->ends_at->isAfter(now()->addDays($days))
            || $subscription->nextPlan?->isFree() || (!$isTrial && $subscription->plan->isFree())
            || $this->paidUntil($workspace)?->isAfter($subscription->ends_at)
            || ($subscription->metadata['reminded_for'] ?? null) === $deadline) {
            return false;
        }
        Subscription::withoutEvents(fn () => $subscription->update(['metadata' => [...$subscription->metadata ?? [], 'reminded_for' => $deadline]]));
        $this->tell($workspace, $isTrial ? 'trial_ending' : 'ending', ['date' => $subscription->ends_at, 'plan' => $subscription->plan->name]);

        return true;
    }

    /** @param  array<string, mixed>  $details */
    private function tell(Workspace $workspace, string $kind, array $details = []): void
    {
        $this->notifier->tell($workspace->id, 'subscription', ['kind' => $kind, ...$details]);
        $owner = $workspace->owner;
        // Aucune boite aux lettres n'existe pour les comptes de demonstration
        if ($owner && !str_ends_with($owner->email, '@' . DemoAccounts::DOMAIN)) {
            $owner->notify(new SubscriptionNotice($workspace, $kind, $details));
        }
    }

    // ------------------------------------------------------------------

    /** L'administration et la commande planifiee agissent hors de tout espace courant : le filtre est explicite. */
    private function paymentsOf(Workspace $workspace): Builder
    {
        return PaymentProof::withoutGlobalScope('workspace')->where('workspace_id', $workspace->id);
    }

    private function lockPayment(PaymentProof $payment): PaymentProof
    {
        return PaymentProof::withoutGlobalScope('workspace')->whereKey($payment->id)->lock('for no key update')->firstOrFail();
    }
}
