<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Categories de produits, conditionnements par produit (« 1 carton = 40 pieces ») et
 * rattachement direct des variantes et des contacts a leur espace.
 *
 * Les cles etrangeres composees (id, workspace_id) font refuser par PostgreSQL lui-meme
 * un lien entre deux espaces, meme si un controle applicatif manquait.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_categories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
        });
        DB::statement('CREATE UNIQUE INDEX product_categories_workspace_name_unique ON product_categories (workspace_id, lower(name))');

        Schema::table('products', function (Blueprint $table) {
            $table->string('origin_country', 2)->nullable()->after('description');
            $table->unique(['id', 'workspace_id']);
        });
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_category_same_workspace FOREIGN KEY (category_id, workspace_id) REFERENCES product_categories (id, workspace_id) ON DELETE SET NULL (category_id)');

        Schema::table('suppliers', function (Blueprint $table) {
            $table->unique(['id', 'workspace_id']);
            $table->string('country', 2)->nullable()->default(null)->change(); // un pays non saisi n'est pas « CN »
        });

        Schema::create('product_packagings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('product_id');
            $table->foreignUuid('unit_id')->constrained()->restrictOnDelete();
            $table->decimal('quantity', 18, 6); // contenu, en unite de base du produit
            $table->timestamps();

            $table->unique(['product_id', 'unit_id']);
            $table->foreign(['product_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('products')->cascadeOnDelete();
        });
        DB::statement('ALTER TABLE product_packagings ADD CONSTRAINT product_packagings_quantity_positive CHECK (quantity > 0)');

        // 1 carton ne vaut pas toujours 1 piece : le contenu depend du produit
        Schema::table('units', fn (Blueprint $table) => $table->decimal('base_factor', 18, 8)->nullable()->default(null)->change());
        DB::table('units')->whereNull('workspace_id')->whereIn('symbol', ['ctn', 'box', 'pack'])->update(['base_factor' => null]);
        DB::statement('CREATE UNIQUE INDEX units_global_symbol_unique ON units (symbol) WHERE workspace_id IS NULL');
        DB::statement('ALTER TABLE units ADD CONSTRAINT units_factor_positive CHECK (base_factor > 0)');

        $this->attachToWorkspace('product_variants', 'products', 'product_id');
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropUnique(['barcode']);
            $table->dropUnique(['product_id', 'code']);
            $table->uuid('base_unit_id')->nullable()->change(); // l'unite est celle du produit
        });
        DB::statement('CREATE UNIQUE INDEX product_variants_workspace_code_unique ON product_variants (workspace_id, code) WHERE deleted_at IS NULL');
        DB::statement('CREATE UNIQUE INDEX product_variants_workspace_barcode_unique ON product_variants (workspace_id, barcode) WHERE deleted_at IS NULL');

        $this->attachToWorkspace('supplier_contacts', 'suppliers', 'supplier_id');
        Schema::table('supplier_contacts', fn (Blueprint $table) => $table->string('whatsapp', 50)->nullable()->after('mobile'));
    }

    public function down(): void
    {
        Schema::table('supplier_contacts', function (Blueprint $table) {
            $table->dropForeign(['supplier_id', 'workspace_id']);
            $table->dropColumn(['whatsapp', 'workspace_id']);
        });

        DB::statement('DROP INDEX product_variants_workspace_barcode_unique');
        DB::statement('DROP INDEX product_variants_workspace_code_unique');
        DB::statement('UPDATE product_variants v SET base_unit_id = p.base_unit_id FROM products p WHERE p.id = v.product_id AND v.base_unit_id IS NULL');
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropForeign(['product_id', 'workspace_id']);
            $table->dropColumn('workspace_id');
            $table->uuid('base_unit_id')->nullable(false)->change();
            $table->unique('code');
            $table->unique('barcode');
            $table->unique(['product_id', 'code']);
        });

        DB::statement('ALTER TABLE units DROP CONSTRAINT units_factor_positive');
        DB::statement('DROP INDEX units_global_symbol_unique');
        DB::table('units')->whereNull('base_factor')->update(['base_factor' => 1]);
        Schema::table('units', fn (Blueprint $table) => $table->decimal('base_factor', 18, 8)->default(1)->nullable(false)->change());

        Schema::dropIfExists('product_packagings');
        DB::statement('ALTER TABLE products DROP CONSTRAINT products_category_same_workspace');
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn('origin_country');
        });
        DB::table('suppliers')->whereNull('country')->update(['country' => 'CN']);
        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->string('country', 2)->default('CN')->nullable(false)->change();
        });
        Schema::dropIfExists('product_categories');
    }

    /** Ajoute workspace_id a une table enfant, repris du parent pour les lignes existantes. */
    private function attachToWorkspace(string $child, string $parent, string $key): void
    {
        Schema::table($child, fn (Blueprint $table) => $table->uuid('workspace_id')->nullable()->after('id'));
        DB::statement("UPDATE {$child} c SET workspace_id = p.workspace_id FROM {$parent} p WHERE p.id = c.{$key}");
        Schema::table($child, function (Blueprint $table) use ($parent, $key) {
            $table->uuid('workspace_id')->nullable(false)->change();
            $table->foreign([$key, 'workspace_id'])->references(['id', 'workspace_id'])->on($parent)->cascadeOnDelete();
        });
    }
};
