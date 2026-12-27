<?php

namespace App\Concerns;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/**
 * Journal d'audit : qui a cree, modifie ou supprime quoi, avec les valeurs avant et apres.
 */
trait RecordsAudit
{
    protected static function bootRecordsAudit(): void
    {
        static::created(fn (Model $model) => self::audit($model, 'created', [], $model->getAttributes()));
        static::updated(fn (Model $model) => self::audit(
            $model,
            'updated',
            array_intersect_key($model->getRawOriginal(), $model->getChanges()),
            $model->getChanges(),
        ));
        static::deleted(fn (Model $model) => self::audit($model, 'deleted', $model->getRawOriginal(), []));
    }

    private static function audit(Model $model, string $event, array $old, array $new): void
    {
        $ignored = ['id', 'workspace_id', 'created_at', 'updated_at', 'deleted_at'];
        $old = Arr::except($old, $ignored);
        $new = Arr::except($new, $ignored);

        // Une ligne commune a tous les espaces n'entre dans le journal d'aucun
        if (!$model->workspace_id || ($event === 'updated' && !$new)) {
            return;
        }

        AuditLog::create([
            'workspace_id' => $model->workspace_id,
            'user_id' => Auth::id(),
            'event' => $event,
            'auditable_type' => $model->getMorphClass(),
            'auditable_id' => $model->getKey(),
            'old_values' => $old ?: null,
            'new_values' => $new ?: null,
            'changed_attributes' => $event === 'updated' ? array_keys($new) : null,
            'ip_address' => request()->ip(),
            'user_agent' => Str::limit((string) request()->userAgent(), 180) ?: null,
        ]);
    }
}
