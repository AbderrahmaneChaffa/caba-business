<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * « related_type » avait ete cree comme un identifiant alors qu'il contient un nom de fiche
 * (voyage, achat, depense). La colonne n'a jamais ete utilisee.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE documents ALTER COLUMN related_type TYPE varchar(50) USING related_type::text');
        DB::statement('CREATE INDEX documents_workspace_related_index ON documents (workspace_id, related_type, related_id)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX documents_workspace_related_index');
        DB::statement('ALTER TABLE documents ALTER COLUMN related_type TYPE uuid USING NULL');
    }
};
