<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Regles d'acces par ligne, a poser dans la migration de toute table qui porte un « workspace_id ». Un test
 * echoue si une table l'oublie.
 */
final class RowSecurity
{
    /**
     * Chaque ligne appartient a un espace, et n'existe que pour lui.
     *
     * @param  string|null  $only  condition de plus pour que l'espace voie sa ligne ; l'administration voit les autres
     */
    public static function protect(string $table, string $column = 'workspace_id', ?string $only = null): void
    {
        $rule = "(select app_everywhere()) or {$column} = (select app_workspace())" . ($only ? " and ({$only})" : '');

        DB::statement("alter table {$table} enable row level security");
        DB::statement("create policy workspace_rows on {$table} using ({$rule}) with check ({$rule})");
    }

    /** Memes regles, avec des lignes communes (sans espace) que tous lisent et qu'aucun ne modifie. */
    public static function protectShared(string $table): void
    {
        self::protect($table);
        DB::statement("create policy common_rows on {$table} for select using (workspace_id is null)");
    }

    /**
     * Ouvre aussi certaines lignes aux visiteurs de Caba Market, en lecture seule. Sans cela, une table
     * protegee est vide pour eux.
     */
    public static function publish(string $table, string $condition): void
    {
        DB::statement("create policy market_rows on {$table} for select using ((select app_market()) and ({$condition}))");
    }

    /** Ouvre a un acheteur, en lecture seule, les lignes qui portent son compte. */
    public static function showToBuyer(string $table): void
    {
        DB::statement("create policy buyer_rows on {$table} for select using (user_id = (select app_buyer()))");
    }

    /** Table sans espace : chaque ligne n'existe que pour l'acheteur qui l'a ecrite. */
    public static function ownedByBuyer(string $table): void
    {
        $rule = '(select app_everywhere()) or user_id = (select app_buyer())';

        DB::statement("alter table {$table} enable row level security");
        DB::statement("create policy buyer_rows on {$table} using ({$rule}) with check ({$rule})");
    }

    public static function release(string $table): void
    {
        DB::statement("drop policy if exists buyer_rows on {$table}");
        DB::statement("drop policy if exists market_rows on {$table}");
        DB::statement("drop policy if exists workspace_rows on {$table}");
        DB::statement("drop policy if exists common_rows on {$table}");
        DB::statement("alter table {$table} disable row level security");
    }
}
