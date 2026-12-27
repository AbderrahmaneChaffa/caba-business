<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Empreinte du fichier joint : la meme facture photographiee ou envoyee deux fois se reconnait. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            // Inconnue pour les fichiers deja joints
            $table->char('checksum', 64)->nullable();
            $table->index(['workspace_id', 'checksum']);
        });
    }

    public function down(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->dropIndex(['workspace_id', 'checksum']);
            $table->dropColumn('checksum');
        });
    }
};
