<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CheckSubscription
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string $feature = null)
    {
        $workspace = $request->user()?->currentWorkspace;

        if (!$workspace) {
            return $next($request);
        }

        $subscription = $workspace->activeSubscription;

        // Free plan or no subscription - check free limits
        if (!$subscription || !$subscription->isActive()) {
            if ($feature && !$this->checkFreeLimit($workspace, $feature)) {
                return $this->limitExceededResponse($feature, 'free');
            }
            return $next($request);
        }

        // Check if subscription has access to feature
        if ($feature && !$this->checkFeatureAccess($subscription, $feature)) {
            return $this->featureNotEnabledResponse($feature);
        }

        // Check count-based limits
        if ($feature && !$this->checkCountLimit($subscription, $feature)) {
            return $this->limitExceededResponse($feature, 'subscription');
        }

        return $next($request);
    }

    /**
     * Check free plan limits.
     */
    protected function checkFreeLimit($workspace, string $feature): bool
    {
        $freeLimits = [
            'max_active_trips' => 1,
            'max_products' => 30,
            'max_team_members' => 1,
            'monthly_operations' => 50,
        ];

        $limit = $freeLimits[$feature] ?? 0;

        if ($limit === 0) {
            return false; // Feature not available on free plan
        }

        $current = $this->getCurrentUsage($workspace, $feature);

        return $current < $limit;
    }

    /**
     * Check boolean feature access.
     */
    protected function checkFeatureAccess($subscription, string $feature): bool
    {
        $planFeature = $subscription->plan->features()
            ->where('feature_key', $feature)
            ->first();

        if (!$planFeature) {
            return false;
        }

        return $planFeature->feature_value['enabled'] ?? false;
    }

    /**
     * Check count-based limits.
     */
    protected function checkCountLimit($subscription, string $feature): bool
    {
        $item = $subscription->items()
            ->where('feature_key', $feature)
            ->first();

        if (!$item) {
            return true; // No limit defined
        }

        if (!$item->limit_value) {
            return true; // Unlimited
        }

        return $item->current_usage < $item->limit_value;
    }

    /**
     * Get current usage for a feature.
     */
    protected function getCurrentUsage($workspace, string $feature): int
    {
        return \App\Models\UsageRecord::where('workspace_id', $workspace->id)
            ->where('feature_key', $feature)
            ->where('recorded_at', '>=', now()->startOfMonth())
            ->sum('quantity');
    }

    /**
     * Return limit exceeded response.
     */
    protected function limitExceededResponse(string $feature, string $type)
    {
        return response()->json([
            'error' => [
                'code' => 'QUOTA_EXCEEDED',
                'message' => "Usage limit exceeded for {$feature}. Please upgrade your plan.",
                'feature' => $feature,
                'limit_type' => $type,
                'upgrade_url' => route('subscriptions.upgrade'),
            ]
        ], 403);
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