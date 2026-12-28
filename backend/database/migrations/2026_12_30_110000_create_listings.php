<?php

use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Caba Market : annonces, categories publiques et photos. Une annonce cite un produit existant, elle ne le
 * recopie pas. La table des photos, creee au depart et jamais utilisee, recoit son espace proprietaire.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('product_images')->exists()) {
            throw new RuntimeException('La table product_images contient deja des lignes : les rattacher a leur espace avant cette migration.');
        }
        DB::statement('create extension if not exists pg_trgm');

        Schema::create('market_categories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('slug', 60)->unique();
            $table->jsonb('name'); // {"fr": …, "ar": …, "en": …}
            $table->string('icon', 30);
            $table->unsignedSmallInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('product_images', function (Blueprint $table) {
            $table->dropColumn(['file_name', 'mime_type', 'is_primary']); // toujours du WebP ; la premiere photo est la principale
            $table->foreignUuid('workspace_id')->after('id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
        });
        DB::statement('alter table product_images alter column product_id set not null');
        DB::statement('alter table product_images add constraint product_images_product_id_same_workspace foreign key (product_id, workspace_id) references products (id, workspace_id) on delete cascade');
        DB::statement('create index product_images_order on product_images (product_id, sort_order)');

        Schema::create('listings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('store_id');
            $table->uuid('product_id')->unique();
            $table->foreignUuid('market_category_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('slug', 120)->unique();
            $table->string('title', 140);
            $table->text('description')->nullable();
            $table->jsonb('details')->default('[]'); // [{"label": …, "value": …}]

            // Unite vendue en ligne, et combien d'unites de base elle contient
            $table->foreignUuid('unit_id')->constrained()->restrictOnDelete();
            $table->decimal('unit_quantity', 18, 6);
            // Noms recopies : un visiteur ne lit pas les tables de l'espace
            $table->jsonb('unit_names');

            $table->decimal('price', 18, 6);
            $table->decimal('promo_price', 18, 6)->nullable();
            $table->date('promo_from')->nullable();
            $table->date('promo_until')->nullable();

            $table->string('status', 10)->default('draft');
            $table->text('status_reason')->nullable();
            // Publiee, et son produit est encore vendu : seul critere lu par les visiteurs
            $table->boolean('is_live')->default(false);
            // Ce qu'il reste a vendre en ligne, si le commercant l'a limite
            $table->unsignedInteger('quantity_left')->nullable();
            // Recopie du stock, reservations deduites, en unites de vente. Vide : stock non suivi et sans limite
            $table->unsignedInteger('available')->nullable()->default(0);
            $table->unsignedInteger('sold_count')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->text('search_text');
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->index(['store_id', 'status']);
            $table->index(['is_live', 'market_category_id']);
        });
        $this->sameWorkspace('listings', 'store_id', 'stores', 'cascade');
        $this->sameWorkspace('listings', 'product_id', 'products', 'restrict');
        DB::statement("alter table listings add constraint listings_status_check check (status in ('draft', 'pending', 'published', 'paused', 'rejected', 'removed'))");
        DB::statement('alter table listings add constraint listings_valid check (price > 0 and unit_quantity > 0 and (promo_price is null or (promo_price > 0 and promo_price < price)) and (promo_from is null or promo_until is null or promo_from <= promo_until))');
        DB::statement("alter table listings add constraint listings_live_when_published check (not is_live or status = 'published')");
        DB::statement('create index listings_search on listings using gin (search_text gin_trgm_ops)');
        RowSecurity::protect('listings');
        // Les regles de « stores » s'appliquent aussi a cette recherche : boutique ouverte seulement
        RowSecurity::publish('listings', 'is_live and exists (select 1 from stores where stores.id = store_id)');

        Schema::create('listing_variants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('listing_id');
            $table->uuid('variant_id');
            $table->string('name', 191);
            $table->unsignedSmallInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->decimal('price', 18, 6)->nullable(); // vide : celui de l'annonce
            $table->decimal('promo_price', 18, 6)->nullable();
            $table->unsignedInteger('quantity_left')->nullable();
            $table->unsignedInteger('available')->nullable()->default(0);
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->unique(['listing_id', 'variant_id']);
        });
        $this->sameWorkspace('listing_variants', 'listing_id', 'listings', 'cascade');
        DB::statement('alter table listing_variants add constraint listing_variants_variant_id_foreign foreign key (variant_id) references product_variants (id) on delete cascade');
        DB::statement('alter table listing_variants add constraint listing_variants_valid check ((price is null or price > 0) and (promo_price is null or promo_price > 0))');
        RowSecurity::protect('listing_variants');
        RowSecurity::publish('listing_variants', 'is_active and exists (select 1 from listings where listings.id = listing_id)');

        RowSecurity::protect('product_images');
        RowSecurity::publish('product_images', 'exists (select 1 from listings where listings.product_id = product_images.product_id)');
    }

    public function down(): void
    {
        foreach (['listings', 'product_images'] as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("La table {$table} contient des lignes : restaurer plutot la sauvegarde d'avant la migration.");
            }
        }
        RowSecurity::release('product_images');
        Schema::dropIfExists('listing_variants');
        Schema::dropIfExists('listings');
        Schema::dropIfExists('market_categories');
        DB::statement('drop index product_images_order');
        DB::statement('alter table product_images drop constraint product_images_product_id_same_workspace');
        DB::statement('alter table product_images alter column product_id drop not null');
        Schema::table('product_images', function (Blueprint $table) {
            $table->dropConstrainedForeignId('workspace_id');
            $table->dropConstrainedForeignId('created_by');
            $table->string('file_name');
            $table->string('mime_type');
            $table->boolean('is_primary')->default(false);
        });
        DB::statement('create index product_images_product_id_is_primary_sort_order_index on product_images (product_id, is_primary, sort_order)');
        DB::statement('create index product_images_variant_id_is_primary_sort_order_index on product_images (variant_id, is_primary, sort_order)');
    }

    private function sameWorkspace(string $table, string $column, string $target, string $onDelete): void
    {
        DB::statement("alter table {$table} add constraint {$table}_{$column}_same_workspace foreign key ({$column}, workspace_id) references {$target} (id, workspace_id) on delete {$onDelete}");
    }
};
