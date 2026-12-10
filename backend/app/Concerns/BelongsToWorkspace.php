<?php

namespace App\Concerns;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\App;

/**
 * Trait to automatically scope models to the current workspace.
 *
 * This trait adds a global scope that filters all queries by workspace_id.
 * It also automatically sets the workspace_id when creating new models.
 *
 * Usage:
 *     class Purchase extends Model
 *     {
 *         use BelongsToWorkspace;
 *     }
 *
 * Requirements:
 * - Model must have a `workspace_id` column (foreign key to workspaces table)
 * - Workspace must be resolved via middleware before any model operations
 */
trait BelongsToWorkspace
{
    /**
     * Boot the trait and register the global scope.
     */
    protected static function bootBelongsToWorkspace(): void
    {
        // Add global scope to automatically filter by workspace_id
        static::addGlobalScope('workspace', function (Builder $builder) {
            $workspaceId = self::getCurrentWorkspaceId();

            if ($workspaceId) {
                $builder->where('workspace_id', $workspaceId);
            }
        });

        // Automatically set workspace_id on creation
        static::creating(function (Model $model) {
            $workspaceId = self::getCurrentWorkspaceId();

            if ($workspaceId && !$model->workspace_id) {
                $model->workspace_id = $workspaceId;
            }
        });
    }

    /**
     * Get the current workspace ID from the application container.
     */
    protected static function getCurrentWorkspaceId(): ?string
    {
        // Try to get from app container (set by ResolveTenant middleware)
        if (App::bound('current_workspace_id')) {
            return App::make('current_workspace_id');
        }

        // Try to get from config (fallback)
        return config('workspace.id');
    }

    /**
     * Get the workspace relationship.
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(\App\Models\Workspace::class, 'workspace_id');
    }

    /**
     * Scope a query to include soft deleted workspace records.
     */
    public function scopeWithoutWorkspaceScope(Builder $builder): Builder
    {
        return $builder->withoutGlobalScope('workspace');
    }

    /**
     * Scope a query to a specific workspace.
     */
    public function scopeForWorkspace(Builder $builder, string $workspaceId): Builder
    {
        return $builder->withoutWorkspaceScope()->where('workspace_id', $workspaceId);
    }

    /**
     * Scope a query to the current workspace (explicit).
     */
    public function scopeCurrentWorkspace(Builder $builder): Builder
    {
        $workspaceId = self::getCurrentWorkspaceId();

        if ($workspaceId) {
            return $builder->withoutWorkspaceScope()->where('workspace_id', $workspaceId);
        }

        return $builder;
    }

    /**
     * Determine if the model belongs to the current workspace.
     */
    public function belongsToCurrentWorkspace(): bool
    {
        $currentWorkspaceId = self::getCurrentWorkspaceId();

        if (!$currentWorkspaceId) {
            return false;
        }

        return $this->workspace_id === $currentWorkspaceId;
    }
}