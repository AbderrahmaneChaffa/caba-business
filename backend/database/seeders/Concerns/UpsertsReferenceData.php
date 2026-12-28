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

    /**
     * Cree une ligne qui manque. Ce que l'administration a decide depuis (tarif, limite, reglage) reste :
     * ces donnees sont relues a chaque mise en ligne. Seules les cles nouvelles des colonnes JSON sont ajoutees.
     */
    protected function insertMissing(string $table, array $key, array $row, array $jsonColumns = []): void
    {
        $existing = DB::table($table)->where($key)->first();
        if (!$existing) {
            DB::table($table)->insert($row);

            return;
        }
        foreach ($jsonColumns as $column) {
            $kept = json_decode($existing->{$column}, true) ?? [];
            $new = array_diff_key(json_decode($row[$column], true), $kept);
            if ($new !== []) {
                DB::table($table)->where($key)->update([$column => json_encode([...$kept, ...$new])]);
            }
        }
    }
}
