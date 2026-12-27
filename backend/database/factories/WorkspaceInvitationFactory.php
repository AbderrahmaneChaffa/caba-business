<?php

namespace Database\Factories;

use App\Models\Role;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<WorkspaceInvitation>
 */
class WorkspaceInvitationFactory extends Factory
{
    protected $model = WorkspaceInvitation::class;

    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'email' => fake()->unique()->safeEmail(),
            'role_id' => fn () => Role::where('name', 'staff')->whereNull('workspace_id')->firstOrFail()->id,
            'invited_by' => fn (array $attributes) => Workspace::findOrFail($attributes['workspace_id'])->owner_id,
            'status' => 'pending',
        ];
    }
}
