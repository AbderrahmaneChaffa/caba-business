<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Un code n'est unique que dans son espace de travail. L'unicite sur toute la plateforme empechait
 * deux clients d'utiliser « SUP-001 » et revelait a l'un les codes de l'autre.
 *
 * Seules les lignes non supprimees comptent : le code d'une fiche supprimee redevient libre.
 */
return new class extends Migration
{
    /** Tables ayant deja une cle unique (workspace_id, code). */
    private const TABLES = [
        'suppliers', 'products', 'trips', 'purchases', 'expenses', 'warehouses',
        'inventory_adjustments', 'inventory_transfers', 'customers', 'sales',
    ];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropUnique(['code']));
        }

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropUnique(['number']);
            $table->unique(['workspace_id', 'number']);
        });

        Schema::table('products', fn (Blueprint $table) => $table->dropUnique(['barcode']));
        DB::statement('CREATE UNIQUE INDEX products_workspace_barcode_unique ON products (workspace_id, barcode) WHERE deleted_at IS NULL');

        foreach (['suppliers', 'products'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropUnique(['workspace_id', 'code']));
            DB::statement("CREATE UNIQUE INDEX {$name}_workspace_code_unique ON {$name} (workspace_id, code) WHERE deleted_at IS NULL");
        }

        // Categories communes (workspace_id nul) et propres a un espace : NULL n'est egal a rien, d'ou deux index
        Schema::table('expense_categories', fn (Blueprint $table) => $table->dropUnique(['slug']));
        DB::statement('CREATE UNIQUE INDEX expense_categories_global_slug_unique ON expense_categories (slug) WHERE workspace_id IS NULL');
        DB::statement('CREATE UNIQUE INDEX expense_categories_workspace_slug_unique ON expense_categories (workspace_id, slug) WHERE workspace_id IS NOT NULL');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX expense_categories_workspace_slug_unique');
        DB::statement('DROP INDEX expense_categories_global_slug_unique');
        Schema::table('expense_categories', fn (Blueprint $table) => $table->unique('slug'));

        foreach (['suppliers', 'products'] as $name) {
            DB::statement("DROP INDEX {$name}_workspace_code_unique");
            Schema::table($name, fn (Blueprint $table) => $table->unique(['workspace_id', 'code']));
        }

        DB::statement('DROP INDEX products_workspace_barcode_unique');
        Schema::table('products', fn (Blueprint $table) => $table->unique('barcode'));

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropUnique(['workspace_id', 'number']);
            $table->unique('number');
        });

        foreach (self::TABLES as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->unique('code'));
        }
    }
};
