<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cout de revient : une ligne par version. La table n'avait jamais servi ; ses colonnes figees par nature
 * de frais (fret, douane...) laissent place au detail par depense, qui suit les categories de l'espace.
 */
return new class extends Migration
{
    private const FIXED_KINDS = ['freight_cost', 'customs_duty', 'insurance', 'handling', 'other_charges'];

    public function up(): void
    {
        if (DB::table('landed_costs')->exists()) {
            throw new RuntimeException('La table landed_costs contient deja des lignes : les reprendre avant cette migration.');
        }

        Schema::table('landed_costs', function (Blueprint $table) {
            $table->dropUnique(['purchase_item_id']);
            $table->dropColumn([...self::FIXED_KINDS, 'allocation_method']);
            $table->unsignedInteger('version')->after('purchase_item_id');
            $table->boolean('is_current')->default(true)->after('version');
            $table->decimal('expenses_total', 18, 6)->default(0)->after('product_cost');
            $table->boolean('is_estimated')->default(false)->after('landed_cost_per_unit_dzd');
            $table->uuid('calculated_by')->nullable()->change(); // recalcul lance en ligne de commande

            $table->dropForeign(['purchase_id']);
            $table->dropForeign(['purchase_item_id']);
            $table->foreign(['purchase_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchases')->cascadeOnDelete();
            $table->foreign(['purchase_item_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchase_items')->cascadeOnDelete();
            $table->unique(['purchase_item_id', 'version']);
            $table->index('purchase_id');
        });
        DB::statement('CREATE UNIQUE INDEX landed_costs_one_current ON landed_costs (purchase_item_id) WHERE is_current');
        DB::statement('ALTER TABLE landed_costs ADD CONSTRAINT landed_costs_total_is_the_sum
            CHECK (total_landed_cost = product_cost + expenses_total AND product_cost >= 0 AND expenses_total >= 0 AND quantity_base > 0)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE landed_costs DROP CONSTRAINT landed_costs_total_is_the_sum');
        DB::statement('DROP INDEX landed_costs_one_current');
        DB::table('landed_costs')->delete(); // recalculables avec costs:refresh
        Schema::table('landed_costs', function (Blueprint $table) {
            $table->dropUnique(['purchase_item_id', 'version']);
            $table->dropIndex(['purchase_id']);
            $table->dropForeign(['purchase_item_id', 'workspace_id']);
            $table->dropForeign(['purchase_id', 'workspace_id']);
            $table->foreign('purchase_id')->references('id')->on('purchases')->cascadeOnDelete();
            $table->foreign('purchase_item_id')->references('id')->on('purchase_items')->cascadeOnDelete();
            $table->uuid('calculated_by')->nullable(false)->change();
            $table->dropColumn(['version', 'is_current', 'expenses_total', 'is_estimated']);
            foreach (self::FIXED_KINDS as $column) {
                $table->decimal($column, 18, 6)->default(0);
            }
            $table->enum('allocation_method', ['weight', 'value', 'quantity', 'volume', 'manual'])->default('value');
            $table->unique(['purchase_item_id']);
        });
    }
};
