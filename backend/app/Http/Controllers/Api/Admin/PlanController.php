<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\PlatformLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Offres. On ne peut ni en creer ni en supprimer : des abonnements et la page d'accueil en dependent.
 * Une limite changee vaut aussitot pour tous les abonnes ; un prix, seulement pour les suivants.
 */
class PlanController extends Controller
{
    public function index(): JsonResponse
    {
        $open = DB::table('subscriptions')->whereIn('status', ['active', 'trial'])->selectRaw('plan_id, count(*) as total')->groupBy('plan_id')->pluck('total', 'plan_id');

        return response()->json(['data' => Plan::orderBy('sort_order')->get()->map(fn (Plan $plan) => [...self::format($plan), 'subscribers' => (int) ($open[$plan->id] ?? 0)])]);
    }

    public function update(Request $request, Plan $plan): JsonResponse
    {
        $money = ['required', 'decimal:0,2', 'min:0', 'max:99999999'];
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:500'],
            'price_monthly' => $money,
            'price_yearly' => $money,
            'trial_days' => ['required', 'integer', 'min:0', 'max:365'],
            'is_active' => ['required', 'boolean'],
            // Les cles existantes seulement : une limite inconnue ne serait controlee nulle part
            'limits' => ['required', 'array:' . implode(',', array_keys($plan->limits))],
            'limits.*' => ['required', 'integer', 'min:0', 'max:1000000000'],
            'features' => ['required', 'array:' . implode(',', array_keys($plan->features))],
            'features.*' => ['required', 'boolean'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        if (!$data['is_active'] && in_array($plan->slug, ['free', config('billing.trial_plan')], true)) {
            return $this->validationError(['is_active' => [__('workspace.plan_required')]]);
        }

        DB::transaction(function () use ($plan, $data) {
            $before = self::format($plan);
            $plan->update([
                ...collect($data)->except(['limits', 'features', 'reason'])->all(),
                'limits' => [...$plan->limits, ...array_map('intval', $data['limits'])],
                'features' => [...$plan->features, ...array_map('boolval', $data['features'])],
            ]);
            $after = self::format($plan->refresh());
            $changed = array_filter(array_keys($after), fn (string $key) => $after[$key] !== $before[$key]);
            if ($changed) {
                PlatformLog::record(
                    PlatformLog::ADMIN,
                    'plan_updated',
                    $plan,
                    ['before' => array_intersect_key($before, array_flip($changed)), 'after' => array_intersect_key($after, array_flip($changed))],
                    $data['reason'],
                );
            }
        });

        return response()->json(['data' => self::format($plan)]);
    }

    /** @return array<string, mixed> */
    private static function format(Plan $plan): array
    {
        return $plan->only(['id', 'slug', 'name', 'description', 'price_monthly', 'price_yearly', 'currency', 'trial_days', 'limits', 'features', 'is_active']);
    }
}
