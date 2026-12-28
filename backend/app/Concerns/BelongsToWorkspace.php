<?php

namespace App\Concerns;

use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * Donnees appartenant a un seul espace de travail.
 *
 * - Toute lecture est limitee a l'espace de la requete ; sans espace etabli, elle echoue.
 * - Toute ecriture visant un autre espace est refusee.
 *
 * Hors requete HTTP (tache, commande), etablir l'espace ou retirer explicitement le filtre
 * avec withoutGlobalScope('workspace').
 */
trait BelongsToWorkspace
{
    protected static function bootBelongsToWorkspace(): void
    {
        static::addGlobalScope('workspace', function (Builder $builder) {
            // Un visiteur de Caba Market n'a pas d'espace : la base ne lui montre que les lignes publiees, et a un
            // acheteur dans son compte, que les siennes
            if (!CurrentWorkspace::isMarketVisitor()) {
                $builder->where($builder->qualifyColumn('workspace_id'), CurrentWorkspace::id());
            }
        });

        static::creating(function (Model $model) {
            $model->workspace_id ??= CurrentWorkspace::id();
        });

        static::saving(fn (Model $model) => self::refuseForeignWorkspace($model));
        static::deleting(fn (Model $model) => self::refuseForeignWorkspace($model));
    }

    private static function refuseForeignWorkspace(Model $model): void
    {
        $current = CurrentWorkspace::idOrNull();

        if (($current && $model->workspace_id && $model->workspace_id !== $current)
            || ($model->exists && $model->isDirty('workspace_id'))) {
            throw new LogicException('Ecriture refusee : cette donnee appartient a un autre espace de travail.');
        }
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
