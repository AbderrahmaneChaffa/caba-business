<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;

class PlanController extends Controller
{
    /** Prevues dans les offres, pas encore developpees : elles ne s'annoncent pas. */
    private const NOT_BUILT = ['advanced_analytics', 'api_access'];

    /**
     * Offres publiees, affichees sur la page d'accueil.
     */
    public function index(): JsonResponse
    {
        $plans = Plan::where('is_active', true)->orderBy('sort_order')->get()->map(fn (Plan $plan) => [
            'slug' => $plan->slug,
            'name' => $plan->name,
            'price_monthly' => (float) $plan->price_monthly,
            'price_yearly' => (float) $plan->price_yearly,
            'currency' => $plan->currency,
            'trial_days' => $plan->trial_days,
            'limits' => $plan->limits,
            'features' => Arr::except($plan->features, self::NOT_BUILT),
        ]);

        return response()->json(['plans' => $plans]);
    }
}
