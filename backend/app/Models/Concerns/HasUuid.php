<?php

namespace App\Models\Concerns;

use Illuminate\Support\Str;

trait HasUuid
{
    protected static function bootHasUuid(): void
    {
        static::creating(function ($model) {
            if (empty($model->{$model->getKeyName()})) {
                // Une chaine, pas un objet UUID : l'objet ne survit pas a la serialisation dans la file d'attente
                $model->{$model->getKeyName()} = (string) Str::uuid();
            }
        });
    }

    /**
     * Sans cela Eloquent convertit la cle en entier et tronque l'UUID.
     */
    public function initializeHasUuid(): void
    {
        $this->incrementing = false;
        $this->keyType = 'string';
    }
}
