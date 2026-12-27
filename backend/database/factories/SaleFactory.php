<?php

namespace Database\Factories;

use App\Models\Sale;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Sale>
 */
class SaleFactory extends Factory
{
    protected $model = Sale::class;

    public function definition(): array
    {
        return [
            'code' => 'SAL-' . Str::upper(Str::random(6)),
            'customer_id' => \App\Models\Customer::inRandomOrder()->first()?->id,
            'status' => fake()->randomElement(['draft', 'confirmed', 'partial', 'delivered', 'cancelled', 'returned']),
            'sale_date' => fake()->dateTimeBetween('-30 days', 'now'),
            'currency_id' => \App\Models\Currency::inRandomOrder()->first()?->id,
            'created_by' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}