<?php

use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Commandes de Caba Market. Une commande en attente est la reservation de ses pieces : il n'y a pas de compteur
 * a part qui pourrait se deregler. Acceptee, elle cite la vente que Caba Business a enregistree pour elle.
 * Les ventes existantes gardent tout ; elles recoivent l'origine « internal ».
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->string('source', 10)->default('internal');
        });
        DB::statement("alter table sales add constraint sales_source_check check (source in ('internal', 'market'))");

        // Un envoi de panier : sa cle, et de quoi reconnaitre le meme contenu. Aucune donnee personnelle
        Schema::create('market_checkouts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('key')->unique();
            $table->char('fingerprint', 64);
            $table->timestamp('created_at');
        });

        Schema::create('market_orders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('store_id');
            $table->foreignUuid('checkout_id')->constrained('market_checkouts')->restrictOnDelete();
            $table->string('number', 20)->unique();
            $table->string('status', 10)->default('pending');
            $table->text('status_reason')->nullable();
            $table->timestamp('expires_at')->nullable();

            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete(); // compte de l'acheteur
            $table->uuid('customer_id')->nullable();
            $table->uuid('sale_id')->nullable()->unique();
            $table->uuid('warehouse_id')->nullable();

            $table->string('contact_name', 120);
            $table->string('contact_phone', 30);
            $table->string('phone_key', 9); // les neuf derniers chiffres : 0550…, +213550… designent la meme ligne
            $table->string('contact_email', 191)->nullable();
            $table->string('locale', 2)->default('fr');
            $table->string('fulfilment', 10);
            $table->unsignedSmallInteger('wilaya')->nullable();
            $table->string('commune', 80)->nullable();
            $table->string('address', 255)->nullable();
            $table->string('note', 500)->nullable();
            $table->string('payment_method', 30);
            $table->string('carrier', 80)->nullable();
            $table->string('tracking_number', 80)->nullable();

            $table->decimal('subtotal', 18, 6);
            $table->decimal('delivery_fee', 18, 6)->default(0);
            $table->decimal('total', 18, 6);
            $table->decimal('platform_fee', 18, 6)->default(0); // aucun bareme n'est decide
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->index(['workspace_id', 'status', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index('checkout_id');
        });
        DB::statement("alter table market_orders add constraint market_orders_status_check check (status in ('pending', 'confirmed', 'preparing', 'ready', 'shipped', 'delivered', 'refused', 'cancelled', 'refunded'))");
        // Acceptee, une commande a toujours sa vente ; avant, jamais
        DB::statement("alter table market_orders add constraint market_orders_sale_when_accepted check (case when status in ('pending', 'refused') then sale_id is null when status = 'cancelled' then true else sale_id is not null end)");
        DB::statement("alter table market_orders add constraint market_orders_delivery_check check (fulfilment in ('delivery', 'pickup') and (fulfilment = 'pickup' or (wilaya is not null and address is not null)) and (status <> 'shipped' or fulfilment = 'delivery'))");
        DB::statement('alter table market_orders add constraint market_orders_amounts_check check (subtotal >= 0 and delivery_fee >= 0 and platform_fee >= 0 and total = subtotal + delivery_fee)');
        DB::statement("create index market_orders_expiring on market_orders (expires_at) where status = 'pending'");
        DB::statement("create index market_orders_pending_by_phone on market_orders (store_id, phone_key) where status = 'pending'");
        $this->sameWorkspace('market_orders', 'store_id', 'stores', 'restrict');
        $this->sameWorkspace('market_orders', 'customer_id', 'customers', 'restrict');
        $this->sameWorkspace('market_orders', 'sale_id', 'sales', 'restrict');
        $this->sameWorkspace('market_orders', 'warehouse_id', 'warehouses', 'restrict');
        RowSecurity::protect('market_orders');

        Schema::create('market_order_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('order_id');
            $table->uuid('listing_id')->nullable();
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->foreignUuid('unit_id')->constrained()->restrictOnDelete();
            // Tels que l'acheteur les a vus : l'annonce peut changer ou disparaitre ensuite
            $table->string('title', 140);
            $table->string('variant_name', 191)->nullable();
            $table->jsonb('unit_names');
            $table->unsignedInteger('quantity');
            $table->decimal('quantity_base', 18, 6);
            $table->decimal('unit_price', 18, 6);
            $table->decimal('line_total', 18, 6);
            // Prise sur la quantite que le commercant avait limitee en ligne : a rendre en cas d'annulation
            $table->boolean('is_limited')->default(false);
            $table->unsignedSmallInteger('position')->default(0);

            $table->index('order_id');
            $table->index(['product_id', 'variant_id']);
        });
        DB::statement('alter table market_order_items add constraint market_order_items_valid check (quantity > 0 and quantity_base > 0 and unit_price > 0 and line_total = unit_price * quantity)');
        $this->sameWorkspace('market_order_items', 'order_id', 'market_orders', 'cascade');
        $this->sameWorkspace('market_order_items', 'product_id', 'products', 'restrict');
        DB::statement('alter table market_order_items add constraint market_order_items_variant_of_product foreign key (variant_id, product_id) references product_variants (id, product_id) on delete restrict');
        DB::statement('alter table market_order_items add constraint market_order_items_listing_id_same_workspace foreign key (listing_id, workspace_id) references listings (id, workspace_id) on delete set null (listing_id)');
        RowSecurity::protect('market_order_items');

        Schema::create('market_order_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('order_id');
            $table->string('from_status', 10)->nullable();
            $table->string('to_status', 10);
            $table->string('actor', 10);
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->text('reason')->nullable();
            $table->timestamp('created_at', 3);

            $table->index(['order_id', 'created_at']);
        });
        DB::statement("alter table market_order_events add constraint market_order_events_actor_check check (actor in ('customer', 'merchant', 'system'))");
        $this->sameWorkspace('market_order_events', 'order_id', 'market_orders', 'cascade');
        RowSecurity::protect('market_order_events');
    }

    public function down(): void
    {
        if (DB::table('market_orders')->exists()) {
            throw new RuntimeException('Des commandes existent : restaurer plutot la sauvegarde d\'avant la migration.');
        }
        foreach (['market_order_events', 'market_order_items', 'market_orders', 'market_checkouts'] as $table) {
            Schema::dropIfExists($table);
        }
        DB::statement('alter table sales drop constraint sales_source_check');
        Schema::table('sales', fn (Blueprint $table) => $table->dropColumn('source'));
    }

    private function sameWorkspace(string $table, string $column, string $target, string $onDelete): void
    {
        DB::statement("alter table {$table} add constraint {$table}_{$column}_same_workspace foreign key ({$column}, workspace_id) references {$target} (id, workspace_id) on delete {$onDelete}");
    }
};
