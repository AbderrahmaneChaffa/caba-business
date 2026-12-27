<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Fournisseur habituel d'un produit, facultatif. La cle composee fait refuser par PostgreSQL
 * un fournisseur d'un autre espace.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->uuid('supplier_id')->nullable()->after('category_id');
            $table->index(['workspace_id', 'supplier_id']);
        });
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_supplier_same_workspace FOREIGN KEY (supplier_id, workspace_id) REFERENCES suppliers (id, workspace_id) ON DELETE SET NULL (supplier_id)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE products DROP CONSTRAINT products_supplier_same_workspace');
        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['workspace_id', 'supplier_id']);
            $table->dropColumn('supplier_id');
        });
    }
};
