<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Prix de vente decides par l'entreprise, par unite : un carton n'est pas toujours vendu le prix de quarante
 * pieces. Un prix remplace reste dans l'historique, avec le cout qui l'avait justifie.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_prices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->foreignUuid('unit_id')->constrained()->restrictOnDelete();
            $table->decimal('price', 18, 6);
            // Pour l'unite de base, au jour de la decision ; null si aucun cout n'etait connu
            $table->decimal('unit_cost_dzd', 18, 6)->nullable();
            $table->decimal('target_margin', 5, 2)->nullable();
            $table->string('rounding', 20)->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->index(['workspace_id', 'product_id', 'variant_id']);
        });
        Schema::table('workspace_settings', fn (Blueprint $table) => $table->json('pricing_settings')->nullable());

        DB::unprepared(<<<'SQL'
            ALTER TABLE product_prices
                ADD CONSTRAINT product_prices_product_id_same_workspace FOREIGN KEY (product_id, workspace_id) REFERENCES products (id, workspace_id) ON DELETE CASCADE,
                ADD CONSTRAINT product_prices_variant_of_product FOREIGN KEY (variant_id, product_id) REFERENCES product_variants (id, product_id) ON DELETE CASCADE,
                ADD CONSTRAINT product_prices_valid CHECK (price > 0 AND unit_cost_dzd >= 0 AND target_margin > 0 AND target_margin < 100);
            -- Un seul prix en vigueur par article et par unite, avec ou sans variante
            CREATE UNIQUE INDEX product_prices_current ON product_prices (product_id, variant_id, unit_id) NULLS NOT DISTINCT WHERE ended_at IS NULL;
        SQL);
    }

    public function down(): void
    {
        if (DB::table('product_prices')->exists()) {
            throw new RuntimeException('Des prix de vente sont enregistres : les sauvegarder avant de revenir en arriere.');
        }
        Schema::table('workspace_settings', fn (Blueprint $table) => $table->dropColumn('pricing_settings'));
        Schema::drop('product_prices');
    }
};
