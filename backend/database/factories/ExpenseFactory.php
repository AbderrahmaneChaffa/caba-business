<?php

namespace Database\Factories;

use App\Models\Expense;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Expense>
 */
class ExpenseFactory extends Factory
{
    protected $model = Expense::class;

    public function definition(): array
    {
        return [
            'code' => 'EXP-' . Str::upper(Str::random(6)),
            'workspace_id' => \App\Models\Workspace::inRandomOrder()->first()?->id,
            'expense_category_id' => \App\Models\ExpenseCategory::inRandomOrder()->first()?->id,
            'currency_id' => \App\Models\Currency::inRandomOrder()->first()?->id,
            'expense_date' => fake()->dateTimeBetween('-30 days', 'now'),
            'amount' => fake()->randomFloat(2, 100, 10000),
            'amount_dzd' => fake()->randomFloat(2, 10000, 1000000),
            'status' => fake()->randomElement(['draft', 'submitted', 'approved', 'rejected', 'allocated']),
            'allocation_type' => 'direct',
            'created_by' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}