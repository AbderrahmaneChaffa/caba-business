<?php

namespace Database\Factories;

use App\Models\Currency;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Currency>
 */
class CurrencyFactory extends Factory
{
    protected $model = Currency::class;

    public function definition(): array
    {
        $symbols = ['$', '€', '£', '¥', '₺', '₹', '₽', '₩', '₪', 'DA'];
        return [
            'code' => Str::upper(Str::random(3)),
            'name' => fake()->word() . ' Currency',
            'symbol' => fake()->randomElement($symbols),
            'symbol_native' => fake()->randomElement($symbols),
            'decimal_places' => 2,
            'thousands_separator' => ',',
            'decimal_separator' => '.',
            'symbol_first' => fake()->boolean(),
            'is_base' => false,
            'is_active' => true,
            'is_custom' => true,
            'sort_order' => fake()->numberBetween(1, 100),
        ];
    }
}