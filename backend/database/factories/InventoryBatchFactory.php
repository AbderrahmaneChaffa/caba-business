<?php

namespace Database\Factories;

use App\Models\InventoryBatch;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\InventoryBatch>
 */
class InventoryBatchFactory extends Factory
{
    protected $model = InventoryBatch::class;

    public function definition(): array
    {
        return [
            'workspace_id' => \App\Models\Workspace::inRandomOrder()->first()?->id,
            'warehouse_id' => \App\Models\Warehouse::inRandomOrder()->first()?->id,
            'product_id' => \App\Models\Product::inRandomOrder()->first()?->id,
            'received_date' => fake()->dateTimeBetween('-30 days', 'now'),
            'quantity_received' => fake()->randomFloat(2, 10, 1000),
            'quantity_remaining' => fake()->randomFloat(2, 10, 1000),
            'unit_cost' => fake()->randomFloat(2, 100, 10000),
            'status' => 'active',
        ];
    }
}