<?php

namespace App\Http\Controllers\Api;

use App\Billing\PaymentProvider;
use App\Http\Controllers\Controller;
use App\Models\PaymentProof;
use App\Models\Plan;
use App\Models\SystemSetting;
use App\Models\Workspace;
use App\Services\SubscriptionService;
use App\Services\WorkspaceInspector;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;

/** Abonnement de l'espace : etat, consommation, offres et ce que couterait chacune aujourd'hui. */
class SubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionService $subscriptions, private readonly WorkspaceInspector $inspector, private readonly PaymentProvider $provider)
    {
    }

    public function show(Workspace $workspace): JsonResponse
    {
        $workspace->unsetRelation('currentSubscription');
        $current = $workspace->currentSubscription;
        $usage = $this->inspector->usage($workspace);
        $paidUntil = $this->subscriptions->paidUntil($workspace);
        $open = PaymentProof::with(['plan', 'fromPlan'])->whereIn('status', PaymentProof::OPEN)->latest()->first();
        $following = PaymentProof::with('plan')->running()->where('period_starts_at', '>', now())->orderBy('period_starts_at')->first();

        return response()->json(['data' => [
            'access' => $workspace->access(),
            'status' => $current?->status,
            'plan' => $current?->plan->only(['id', 'slug', 'name', 'price_monthly', 'price_yearly', 'currency']),
            'billing_cycle' => $current?->billing_cycle,
            'amount' => $current?->amount,
            'starts_at' => $current?->starts_at,
            'ends_at' => $current?->plan->isFree() ? null : $current?->ends_at,
            'grace_ends_at' => $current?->graceEndsAt(),
            'paid_until' => $paidUntil,
            'next' => match (true) {
                $following !== null => ['plan' => $following->plan->only(['id', 'slug', 'name']), 'billing_cycle' => $following->billing_cycle, 'starts_at' => $following->period_starts_at, 'paid' => true],
                $current?->nextPlan !== null => ['plan' => $current->nextPlan->only(['id', 'slug', 'name']), 'billing_cycle' => $current->next_billing_cycle, 'starts_at' => $paidUntil ?? $current->ends_at, 'paid' => $current->nextPlan->isFree()],
                default => null,
            },
            'usage' => Arr::only($usage, ['users', 'trips', 'products', 'storage_mb', 'ai_tokens']),
            'plans' => Plan::where('is_active', true)->orWhere('id', $current?->plan_id)->orderBy('sort_order')->get()->map(fn (Plan $plan) => [
                ...$plan->only(['id', 'slug', 'name', 'price_monthly', 'price_yearly', 'currency', 'limits', 'features']),
                // Personnes a retirer de l'equipe avant de pouvoir choisir cette offre
                'excess_users' => max(0, $usage['users']['used'] - ($plan->getLimit('max_users') ?? PHP_INT_MAX)),
                'quotes' => $plan->isFree() ? null : collect(['monthly', 'yearly'])->mapWithKeys(fn (string $cycle) => [$cycle => $this->subscriptions->quote($workspace, $plan, $cycle)->toArray()]),
            ]),
            'payment' => $open?->summary(),
            'transfer' => $this->provider->instructions(),
            'support' => Arr::only(SystemSetting::current(), ['support_email', 'support_phone']),
        ]]);
    }

    /** Offre qui se paie : prepare le paiement. Elle commence a sa validation, ou a la suite de la periode payee. */
    public function upgrade(Request $request, Workspace $workspace): JsonResponse
    {
        [$plan, $cycle] = $this->choice($request);
        $payment = $this->subscriptions->requestPayment($workspace, $request->user(), $plan, $cycle);

        return response()->json(['data' => $payment->load(['plan', 'fromPlan'])->summary()], 201);
    }

    /** Offre moins chere, autre periodicite ou arret : rien a payer maintenant, effet a la fin de la periode. */
    public function downgrade(Request $request, Workspace $workspace): JsonResponse
    {
        [$plan, $cycle] = $this->choice($request);
        $this->subscriptions->scheduleChange($workspace, $plan, $cycle);

        return $this->show($workspace->refresh());
    }

    /** Renonce au changement prevu. */
    public function reactivate(Workspace $workspace): JsonResponse
    {
        $this->subscriptions->keepCurrentPlan($workspace);

        return $this->show($workspace);
    }

    /** @return array{Plan, string|null} */
    private function choice(Request $request): array
    {
        $data = $request->validate([
            'plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['sometimes', 'in:monthly,yearly'],
        ]);

        return [Plan::findOrFail($data['plan_id']), $data['billing_cycle'] ?? null];
    }
}
