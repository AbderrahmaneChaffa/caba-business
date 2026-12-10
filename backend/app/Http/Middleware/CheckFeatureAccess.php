<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CheckFeatureAccess
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string $feature)
    {
        $workspace = $request->user()?->currentWorkspace;

        if (!$workspace) {
            return $next($request);
        }

        $subscription = $workspace->activeSubscription;

        // Free plan
        if (!$subscription || !$subscription->isActive()) {
            $freeFeatures = [
                'basic_dashboard' => true,
                'trip_management' => true,
                'supplier_management' => true,
                'product_management' => true,
                'purchase_management' => true,
                'expense_management' => true,
                'basic_profitability' => true,
                'inventory_management' => false,
                'sales_management' => false,
                'voice_assistant' => false,
                'ocr_processing' => false,
                'pdf_export' => false,
                'excel_export' => false,
                'advanced_analytics' => false,
            ];

            if (!($freeFeatures[$feature] ?? false)) {
                return $this->featureNotEnabledResponse($feature);
            }

            return $next($request);
        }

        // Paid plan - check feature
        $planFeature = $subscription->plan->features()
            ->where('feature_key', $feature)
            ->first();

        if (!$planFeature || !($planFeature->feature_value['enabled'] ?? false)) {
            return $this->featureNotEnabledResponse($feature);
        }

        return $next($request);
    }

    /**
     * Return feature not enabled response.
     */
    protected function featureNotEnabledResponse(string $feature)
    {
        return response()->json([
            'error' => [
                'code' => 'FEATURE_DISABLED',
                'message' => "Feature {$feature} is not available in your current plan.",
                'feature' => $feature,
                'upgrade_url' => route('subscriptions.upgrade'),
            ]
        ], 403);
    }
}