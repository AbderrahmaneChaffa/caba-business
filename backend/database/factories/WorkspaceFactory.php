<?php

namespace Database\Factories;

use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Workspace>
 */
class WorkspaceFactory extends Factory
{
    protected $model = Workspace::class;

    public function definition(): array
    {
        return [
            'name' => fake()->company(),
            'slug' => Str::slug(fake()->company()) . '-' . Str::random(6),
            'description' => fake()->optional()->paragraph(),
            'default_currency' => 'DZD',
            'default_locale' => 'fr',
            'timezone' => 'Africa/Algiers',
            'status' => 'trial',
            'trial_ends_at' => now()->addDays(14),
            'owner_id' => \App\Models\User::inRandomOrder()->first()?->id ?? \App\Models\User::factory()->create()->id,
        ];
    }
}