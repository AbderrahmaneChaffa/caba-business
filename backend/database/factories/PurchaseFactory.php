<?php

namespace Database\Factories;

use App\Models\Purchase;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Purchase>
 */
class PurchaseFactory extends Factory
{
    protected $model = Purchase::class;

    public function definition(): array
    {
        return [
            'code' => 'PUR-' . Str::upper(Str::random(6)),
            'supplier_id' => \App\Models\Supplier::inRandomOrder()->first()?->id,
            'status' => fake()->randomElement(['draft', 'ordered', 'partial', 'received', 'cancelled']),
            'order_date' => fake()->dateTimeBetween('-30 days', 'now'),
            'currency_id' => \App\Models\Currency::inRandomOrder()->first()?->id,
            'created_by' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}