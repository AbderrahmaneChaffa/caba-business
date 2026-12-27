<?php

namespace App\Concerns;

use App\Exceptions\ApiException;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Listes fournies a tous (workspace_id nul) et completees par chaque espace : devises, unites,
 * categories de depenses. Un espace voit les lignes communes et les siennes ; il ne modifie que les siennes.
 */
trait SharedReference
{
    protected static function bootSharedReference(): void
    {
        static::addGlobalScope('workspace', function (Builder $builder) {
            $column = $builder->qualifyColumn('workspace_id');

            $builder->where(fn (Builder $query) => $query
                ->whereNull($column)
                ->when(CurrentWorkspace::idOrNull(), fn (Builder $query, string $id) => $query->orWhere($column, $id)));
        });

        static::creating(function (Model $model) {
            $model->workspace_id ??= CurrentWorkspace::idOrNull();
        });

        static::saving(fn (Model $model) => self::refuseSharedOrForeign($model));
        static::deleting(fn (Model $model) => self::refuseSharedOrForeign($model));
    }

    private static function refuseSharedOrForeign(Model $model): void
    {
        $current = CurrentWorkspace::idOrNull();

        if ($current && $model->exists && $model->getOriginal('workspace_id') !== $current) {
            throw new ApiException(403, 'READ_ONLY_REFERENCE', 'This reference is shared by all workspaces and cannot be changed.');
        }
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function isShared(): bool
    {
        return $this->workspace_id === null;
    }
}
