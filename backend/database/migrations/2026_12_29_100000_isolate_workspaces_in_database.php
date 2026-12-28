<?php

use App\Support\DatabaseGuard;
use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * L'isolation entre espaces est aussi tenue par PostgreSQL. L'application travaille sous un role qui ne voit que
 * les lignes de l'espace en cours. Aucune donnee n'est modifiee.
 */
return new class extends Migration
{
    /** Lignes communes a tous les espaces : devises, unites, roles fournis… */
    private const SHARED = ['ai_prompts', 'currencies', 'expense_categories', 'payment_methods', 'roles', 'unit_conversions', 'units'];

    /**
     * Comptes, roles attribues et journaux de la plateforme : ils ne sont pas les donnees d'un espace, meme
     * quand une colonne en cite un.
     */
    private const PLATFORM = ['activity_log', 'model_has_roles', 'platform_logs', 'users'];

    public function up(): void
    {
        $role = DatabaseGuard::ROLE;

        // Un role appartient au serveur, pas a la base : une autre base peut deja l'avoir cree
        DB::statement(<<<SQL
            do $$ begin
                create role {$role} nologin;
            exception when duplicate_object or unique_violation then null;
            end $$
            SQL);
        DB::statement("grant {$role} to current_user");
        DB::statement("grant usage on schema public to {$role}");
        DB::statement("grant select, insert, update, delete on all tables in schema public to {$role}");
        DB::statement("grant usage, select on all sequences in schema public to {$role}");
        DB::statement("alter default privileges in schema public grant select, insert, update, delete on tables to {$role}");
        DB::statement("alter default privileges in schema public grant usage, select on sequences to {$role}");

        // Sans reglage, aucun espace : une connexion inconnue ne voit rien
        DB::statement(<<<'SQL'
            create or replace function app_everywhere() returns boolean language sql stable parallel safe as
            $$ select coalesce(current_setting('app.workspace_id', true), '') = '*' $$
            SQL);
        DB::statement(<<<'SQL'
            create or replace function app_workspace() returns uuid language sql stable parallel safe as
            $$ select nullif(nullif(current_setting('app.workspace_id', true), '*'), '')::uuid $$
            SQL);

        foreach ($this->tables() as $table) {
            in_array($table, self::SHARED, true) ? RowSecurity::protectShared($table) : RowSecurity::protect($table);
        }
        RowSecurity::protect('workspaces', 'id');
    }

    public function down(): void
    {
        foreach ([...$this->tables(), 'workspaces'] as $table) {
            RowSecurity::release($table);
        }
        DB::statement('drop function app_everywhere()');
        DB::statement('drop function app_workspace()');
        // Retire ses droits dans cette base. Le role reste : une autre base peut s'en servir
        DB::statement('drop owned by ' . DatabaseGuard::ROLE);
    }

    /** @return list<string> */
    private function tables(): array
    {
        return DB::table('information_schema.columns as columns')
            ->join('information_schema.tables as tables', fn ($join) => $join
                ->on('tables.table_name', '=', 'columns.table_name')->on('tables.table_schema', '=', 'columns.table_schema'))
            ->where('columns.table_schema', 'public')->where('columns.column_name', 'workspace_id')->where('tables.table_type', 'BASE TABLE')
            ->whereNotIn('columns.table_name', self::PLATFORM)->orderBy('columns.table_name')->pluck('columns.table_name')->all();
    }
};
