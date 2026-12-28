<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Cle choisie par l'appareil pour chaque saisie : la meme, envoyee deux fois, redonne la premiere
        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->uuid('id')->primary()->default(DB::raw('gen_random_uuid()'));
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('key');
            $table->char('fingerprint', 64); // adresse et contenu de la premiere demande
            $table->uuid('record_id')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['workspace_id', 'user_id', 'key']);
            $table->index('created_at');
        });

        // Le texte se compose a l'affichage, dans la langue du lecteur : seuls les faits sont gardes
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary()->default(DB::raw('gen_random_uuid()'));
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 50);
            $table->jsonb('data')->default('{}');
            $table->boolean('in_app')->default(true);
            $table->boolean('by_email')->default(false);
            $table->timestamp('emailed_at')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'workspace_id', 'created_at']);
            $table->index('workspace_id');
            $table->index('created_at');
        });

        Schema::table('workspace_settings', function (Blueprint $table) {
            // Ce qui a deja ete signale (produits, ventes, achats) et quand : une alerte ne se repete pas chaque jour
            $table->jsonb('alert_state')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('workspace_settings', fn (Blueprint $table) => $table->dropColumn('alert_state'));
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('idempotency_keys');
    }
};
