<?php

namespace Database\Factories;

use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Subscription>
 */
class SubscriptionFactory extends Factory
{
    protected $model = Subscription::class;

    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'plan_id' => fn () => Plan::where('slug', 'starter')->firstOrFail()->id,
            'status' => 'active',
            'billing_cycle' => 'monthly',
            'amount' => 990,
            'currency' => 'DZD',
            'starts_at' => now(),
        ];
    }
}
