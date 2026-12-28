<?php

use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Signalements d'une annonce ou d'une boutique, et reclamations sur une commande. Une reclamation se lit a trois :
 * l'acheteur, la boutique, l'administration. Un signalement n'est lu que par l'administration : la base elle-meme
 * le cache a la boutique concernee.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('market_cases', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('store_id');
            $table->uuid('listing_id')->nullable();
            $table->uuid('order_id')->nullable();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete(); // auteur, s'il a un compte
            $table->string('kind', 10);
            $table->string('subject', 140); // titre de l'annonce, nom de la boutique ou numero de la commande, tel qu'alors
            $table->string('reason', 30);
            $table->text('message')->nullable();
            $table->string('status', 10)->default('open');
            $table->string('closed_by', 10)->nullable();
            $table->text('decision')->nullable();
            $table->foreignUuid('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('closed_at', 3)->nullable();
            $table->timestamps(3); // la derniere reclamation d'une commande se reconnait a sa date

            $table->unique(['id', 'workspace_id']);
            $table->index(['status', 'kind', 'created_at']);
            $table->index('store_id');
            $table->index('listing_id');
        });
        DB::statement("alter table market_cases add constraint market_cases_kind_check check (kind in ('report', 'claim') and (kind = 'claim') = (order_id is not null) and (kind = 'report' or listing_id is null))");
        DB::statement("alter table market_cases add constraint market_cases_status_check check (status in ('open', 'resolved', 'dismissed') and (status = 'open') = (closed_at is null) and (status = 'open') = (closed_by is null) and closed_by in ('buyer', 'platform'))");
        // Deux envois simultanes de la meme reclamation n'en ouvrent qu'une
        DB::statement("create unique index market_cases_one_open_claim on market_cases (order_id) where status = 'open'");
        $this->sameWorkspace('market_cases', 'store_id', 'stores', 'cascade');
        $this->sameWorkspace('market_cases', 'order_id', 'market_orders', 'cascade');
        $this->sameWorkspace('market_cases', 'listing_id', 'listings', 'set null (listing_id)');
        RowSecurity::protect('market_cases', only: "kind = 'claim'");

        Schema::create('market_case_messages', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('case_id');
            $table->string('author', 10);
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->text('body');
            $table->timestamp('created_at', 3);

            $table->index(['case_id', 'created_at']);
        });
        DB::statement("alter table market_case_messages add constraint market_case_messages_author_check check (author in ('buyer', 'merchant', 'platform'))");
        $this->sameWorkspace('market_case_messages', 'case_id', 'market_cases', 'cascade');
        RowSecurity::protect('market_case_messages');
    }

    public function down(): void
    {
        if (DB::table('market_cases')->exists()) {
            throw new RuntimeException('Des reclamations existent : restaurer plutot la sauvegarde d\'avant la migration.');
        }
        Schema::dropIfExists('market_case_messages');
        Schema::dropIfExists('market_cases');
    }

    private function sameWorkspace(string $table, string $column, string $target, string $onDelete): void
    {
        DB::statement("alter table {$table} add constraint {$table}_{$column}_same_workspace foreign key ({$column}, workspace_id) references {$target} (id, workspace_id) on delete {$onDelete}");
    }
};
