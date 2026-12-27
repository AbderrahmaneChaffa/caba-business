<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Une seule invitation en attente par adresse et par espace, meme avec deux envois simultanes. */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE UNIQUE INDEX workspace_invitations_one_pending ON workspace_invitations (workspace_id, lower(email)) WHERE status = 'pending'");
    }

    public function down(): void
    {
        DB::statement('DROP INDEX workspace_invitations_one_pending');
    }
};
