<?php

namespace App\Concerns;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

/**
 * Journal d'audit : qui a cree, modifie ou supprime quoi, avec les valeurs avant et apres.
 */
trait RecordsAudit
{
    protected static function bootRecordsAudit(): void
    {
        static::created(fn (Model $model) => AuditLog::record($model, 'created', [], $model->getAttributes()));
        static::updated(fn (Model $model) => AuditLog::record(
            $model,
            'updated',
            array_intersect_key($model->getRawOriginal(), $model->getChanges()),
            $model->getChanges(),
        ));
        static::deleted(fn (Model $model) => AuditLog::record($model, 'deleted', $model->getRawOriginal(), []));
    }
}
