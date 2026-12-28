<?php

namespace Database\Factories;

use App\Models\PaymentProof;
use App\Models\Subscription;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * Paiement d'un abonnement, pour l'espace et l'offre de cet abonnement.
 *
 * @extends Factory<PaymentProof>
 */
class PaymentProofFactory extends Factory
{
    protected $model = PaymentProof::class;

    public function definition(): array
    {
        $subscription = fn (array $attributes) => Subscription::findOrFail($attributes['subscription_id']);

        return [
            'subscription_id' => Subscription::factory(),
            'workspace_id' => fn (array $attributes) => $subscription($attributes)->workspace_id,
            'plan_id' => fn (array $attributes) => $subscription($attributes)->plan_id,
            'uploaded_by' => fn (array $attributes) => $subscription($attributes)->workspace->owner_id,
            'number' => fn () => 'CB-' . Str::upper(Str::random(8)),
            'billing_cycle' => 'monthly',
            'price' => 990,
            'amount' => 990,
            'currency' => 'DZD',
            'status' => 'pending',
        ];
    }
}
