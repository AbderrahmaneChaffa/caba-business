<?php

namespace Database\Seeders\Concerns;

use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

trait UpsertsReferenceData
{
    /**
     * Cree ou met a jour une ligne de reference sans changer son identifiant :
     * d'autres tables y font reference.
     */
    protected function upsertReference(string $table, array $key, array $row): void
    {
        DB::table($table)->updateOrInsert(
            $key,
            fn (bool $exists) => $exists ? Arr::except($row, ['id', 'created_at']) : $row,
        );
    }
}
