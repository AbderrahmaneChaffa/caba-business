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
            'expense_category_id' => \App\Models\ExpenseCategory::inRandomOrder()->first()?->id,
            'currency_id' => \App\Models\Currency::where('is_base', true)->value('id'),
            'expense_date' => fake()->dateTimeBetween('-30 days', 'now'),
            'amount' => 1000,
            'amount_dzd' => 1000,
            'status' => 'submitted',
            'created_by' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}
