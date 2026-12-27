<?php

namespace Database\Factories;

use App\Models\Trip;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Trip>
 */
class TripFactory extends Factory
{
    protected $model = Trip::class;

    public function definition(): array
    {
        return [
            'code' => 'TRIP-' . Str::upper(Str::random(6)),
            'name' => fake()->sentence(3),
            'description' => fake()->optional()->paragraph(),
            'status' => fake()->randomElement(['planned', 'in_progress', 'completed', 'cancelled']),
            'departure_date' => fake()->optional()->dateTimeBetween('now', '+30 days'),
            'return_date' => fake()->optional()->dateTimeBetween('+30 days', '+60 days'),
            'currency_id' => \App\Models\Currency::where('code', 'DZD')->first()?->id ?? \App\Models\Currency::factory()->create(['code' => 'DZD'])->id,
            'created_by' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}