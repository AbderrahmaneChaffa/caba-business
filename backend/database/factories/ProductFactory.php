<?php

namespace Database\Factories;

use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Product>
 */
class ProductFactory extends Factory
{
    protected $model = Product::class;

    public function definition(): array
    {
        return [
            'code' => 'PROD-' . Str::upper(Str::random(6)),
            'name' => fake()->words(3, true),
            'description' => fake()->optional()->paragraph(),
            'base_unit_id' => \App\Models\Unit::inRandomOrder()->first()?->id,
            'costing_method' => fake()->randomElement(['FIFO', 'WAC']),
            'is_active' => true,
            'is_sellable' => true,
            'is_purchasable' => true,
            'track_inventory' => true,
        ];
    }
}