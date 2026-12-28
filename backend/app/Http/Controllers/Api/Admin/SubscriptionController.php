<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\PlatformLog;
use App\Models\Subscription;
use App\Models\Workspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    private const STATUSES = ['trial', 'active', 'past_due', 'cancelled', 'expired'];

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'plan' => ['sometimes', 'string', 'max:50'],
        ]);
        $page = Subscription::with(['plan', 'workspace.owner'])
            ->whereHas('workspace', fn ($query) => $query->when($data['search'] ?? null, fn ($query, $text) => $query->where('name', 'ilike', '%' . addcslashes($text, '%_\\') . '%')))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['plan'] ?? null, fn ($query, $plan) => $query->whereHas('plan', fn ($plans) => $plans->where('slug', $plan)))
            ->latest('starts_at')->orderBy('id')
            ->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map(self::format(...)),
            'meta' => Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
        ]);
    }

    /**
     * Correction a la main : prolonger un essai, offrir une periode, changer d'offre. Un virement recu se
     * valide dans les paiements : lui seul compte dans les encaissements et ouvre droit a une deduction.
     * Le prix enregistre est celui de l'offre au jour du changement ; il ne suit pas les hausses.
     */
    public function update(Request $request, Subscription $subscription): JsonResponse
    {
        $data = $request->validate([
            'plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'status' => ['required', Rule::in(self::STATUSES)],
            'billing_cycle' => ['required', 'in:monthly,yearly'],
            // Un abonnement ouvert a toujours un terme ; ceux qui sont termines gardent le leur
            'ends_at' => ['required_if:status,trial,active,past_due', 'nullable', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $isOpen = in_array($data['status'], ['trial', 'active'], true);
        if ($isOpen && Carbon::parse($data['ends_at'])->endOfDay()->isPast()) {
            return $this->validationError(['ends_at' => [__('validation.after', ['attribute' => 'ends_at', 'date' => now()->toDateString()])]]);
        }

        DB::transaction(function () use ($subscription, $data, $isOpen) {
            $workspace = Workspace::whereKey($subscription->workspace_id)->lock('for no key update')->firstOrFail();
            $subscription->refresh();
            if ($isOpen && $workspace->subscriptions()->whereKeyNot($subscription->id)->whereIn('status', ['trial', 'active'])->exists()) {
                throw new ApiException(409, 'CONFLICT', 'This workspace already has another open subscription.');
            }

            $plan = Plan::findOrFail($data['plan_id']);
            $priced = $subscription->plan_id !== $plan->id || $subscription->billing_cycle !== $data['billing_cycle'] || $subscription->status === 'trial';
            $price = $data['billing_cycle'] === 'yearly' ? $plan->price_yearly : $plan->price_monthly;
            $endsAt = isset($data['ends_at']) ? Carbon::parse($data['ends_at'])->endOfDay() : $subscription->ends_at;
            $before = self::snapshot($subscription);
            $subscription->update([
                'plan_id' => $plan->id,
                'status' => $data['status'],
                'billing_cycle' => $data['billing_cycle'],
                'amount' => $data['status'] === 'trial' ? 0 : ($priced ? $price : $subscription->amount),
                'trial_ends_at' => $data['status'] === 'trial' ? $endsAt : null,
                'ends_at' => $endsAt,
                'cancelled_at' => $data['status'] === 'cancelled' ? ($subscription->cancelled_at ?? now()) : null,
                'cancel_reason' => $data['status'] === 'cancelled' ? mb_substr($data['reason'], 0, 191) : null,
                // Le changement prevu par le commercant ne survit pas a cette correction
                'next_plan_id' => null,
                'next_billing_cycle' => null,
            ]);

            // L'espace suit son abonnement, sauf s'il a ete suspendu ou desactive pour une autre raison
            if ($isOpen && in_array($workspace->status, ['trial', 'active'], true)) {
                $workspace->update([
                    'status' => $data['status'],
                    'trial_ends_at' => $data['status'] === 'trial' ? $endsAt : null,
                ]);
            }
            PlatformLog::record(PlatformLog::ADMIN, 'subscription_updated', $subscription, ['before' => $before, 'after' => self::snapshot($subscription->refresh())], $data['reason']);
        });

        return response()->json(['data' => self::format($subscription->refresh()->load(['plan', 'workspace.owner']))]);
    }

    /** @return array<string, mixed> */
    public static function format(Subscription $subscription): array
    {
        return [
            'id' => $subscription->id,
            'workspace' => ['id' => $subscription->workspace->id, 'name' => $subscription->workspace->name, 'owner' => $subscription->workspace->owner?->name],
            'plan' => $subscription->plan->only(['id', 'slug', 'name']),
            'status' => $subscription->status,
            'billing_cycle' => $subscription->billing_cycle,
            'amount' => $subscription->amount,
            'currency' => $subscription->currency,
            'starts_at' => $subscription->starts_at,
            'ends_at' => $subscription->ends_at,
        ];
    }

    /** @return array<string, mixed> */
    private static function snapshot(Subscription $subscription): array
    {
        return [
            'plan' => $subscription->load('plan')->plan->slug,
            'status' => $subscription->status,
            'billing_cycle' => $subscription->billing_cycle,
            'amount' => $subscription->amount,
            'ends_at' => $subscription->ends_at?->toDateString(),
        ];
    }
}
