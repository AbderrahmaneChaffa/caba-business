<?php

namespace Database\Factories;

use App\Models\Supplier;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Supplier>
 */
class SupplierFactory extends Factory
{
    protected $model = Supplier::class;

    public function definition(): array
    {
        return [
            'code' => 'SUP-' . Str::upper(Str::random(6)),
            'name' => fake()->company(),
            'trade_name' => fake()->optional()->company(),
            'country' => fake()->randomElement(['CN', 'TR', 'FR', 'DE', 'ES', 'IT']),
            'is_active' => true,
        ];
    }
}