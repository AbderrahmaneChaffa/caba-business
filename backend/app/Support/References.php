<?php

namespace App\Support;

use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Une fiche deja utilisee ne se supprime pas : elle se desactive.
 *
 * Les tables a verifier sont lues dans les cles etrangeres de PostgreSQL : un nouveau module est donc
 * pris en compte sans rien ajouter ici. Les cles en cascade designent les composants de la fiche
 * (contacts, variantes, conditionnements), pas des utilisations.
 */
final class References
{
    public static function exist(Model $model): bool
    {
        $foreignKeys = DB::select(<<<'SQL'
            select c.conrelid::regclass::text as table_name, a.attname as column_name
            from pg_constraint c
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
            where c.contype = 'f' and c.confdeltype <> 'c' and c.confrelid = ?::regclass
            SQL, [$model->getTable()]);
        // Un produit supprime ne retient pas son fournisseur. Une fiche effacee pour de bon (unite, devise)
        // reste au contraire bloquee : PostgreSQL refuserait de casser le lien.
        $archived = in_array(SoftDeletes::class, class_uses_recursive($model), true);

        foreach ($foreignKeys as $key) {
            $rows = DB::table($key->table_name)->where($key->column_name, $model->getKey())
                ->when($archived && Schema::hasColumn($key->table_name, 'deleted_at'), fn ($query) => $query->whereNull('deleted_at'));

            if ($rows->exists()) {
                return true;
            }
        }

        return false;
    }

    public static function forbid(Model $model, string $message): void
    {
        if (self::exist($model)) {
            throw new ApiException(409, 'IN_USE', $message);
        }
    }
}
