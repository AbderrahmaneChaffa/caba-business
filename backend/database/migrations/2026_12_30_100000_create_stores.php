<?php

use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;

/**
 * Caba Market, premiere etape : la boutique en ligne d'un espace, et ce qu'un visiteur a le droit de lire.
 * Aucune donnee existante n'est modifiee, sauf les offres et les roles, qui recoivent les nouveaux droits.
 */
return new class extends Migration
{
    /** Droit => description et roles qui le recoivent. Le proprietaire et l'administrateur les ont tous. */
    private const PERMISSIONS = [
        'manage_store' => ['Manage the online store', []],
        'manage_listings' => ['Publish products on Caba Market', ['manager']],
        'view_market_orders' => ['View Caba Market orders', ['manager', 'staff', 'accountant']],
        'manage_market_orders' => ['Accept and process Caba Market orders', ['manager', 'staff']],
    ];

    public function up(): void
    {
        // Troisieme portee, « market » : ni un espace, ni toute la plateforme
        DB::statement(<<<'SQL'
            create or replace function app_workspace() returns uuid language sql stable parallel safe as
            $$ select nullif(nullif(nullif(current_setting('app.workspace_id', true), '*'), 'market'), '')::uuid $$
            SQL);
        DB::statement(<<<'SQL'
            create or replace function app_market() returns boolean language sql stable parallel safe as
            $$ select coalesce(current_setting('app.workspace_id', true), '') = 'market' $$
            SQL);

        Schema::create('stores', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('slug', 60)->unique();
            $table->string('name', 80);
            $table->string('headline', 140)->nullable();
            $table->text('description')->nullable();
            $table->string('logo', 120)->nullable();
            $table->string('banner', 120)->nullable();

            $table->string('status', 10)->default('draft');
            $table->text('status_reason')->nullable();
            // Boutique active d'un espace en regle, dont l'offre le permet : seul critere lu par les visiteurs
            $table->boolean('is_open')->default(false);
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('opened_at')->nullable();

            $table->string('phone', 30)->nullable();
            $table->string('whatsapp', 30)->nullable();
            $table->string('email', 191)->nullable();
            $table->unsignedSmallInteger('wilaya')->nullable();
            $table->string('commune', 80)->nullable();
            $table->string('address', 255)->nullable();
            // Identite du vendeur, montree aux acheteurs
            $table->string('legal_name', 191)->nullable();
            $table->string('registry_number', 60)->nullable();
            $table->string('tax_number', 60)->nullable();

            $table->uuid('warehouse_id')->nullable(); // vide : depot par defaut
            $table->boolean('delivery_enabled')->default(false);
            $table->string('delivery_note', 500)->nullable();
            $table->decimal('free_delivery_from', 18, 6)->nullable();
            $table->boolean('pickup_enabled')->default(false);
            $table->string('pickup_note', 500)->nullable();
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->index(['status', 'submitted_at']);
        });
        DB::statement("alter table stores add constraint stores_status_check check (status in ('draft', 'pending', 'active', 'suspended', 'closed'))");
        DB::statement("alter table stores add constraint stores_open_when_active check (not is_open or status = 'active')");
        DB::statement('alter table stores add constraint stores_free_delivery_check check (free_delivery_from >= 0)');
        DB::statement('alter table stores add constraint stores_warehouse_id_same_workspace foreign key (warehouse_id, workspace_id) references warehouses (id, workspace_id) on delete set null (warehouse_id)');
        RowSecurity::protect('stores');
        RowSecurity::publish('stores', 'is_open');

        Schema::create('store_delivery_rates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('store_id');
            $table->unsignedSmallInteger('wilaya');
            $table->decimal('fee', 18, 6);
            $table->unsignedSmallInteger('days_min')->nullable();
            $table->unsignedSmallInteger('days_max')->nullable();
            $table->timestamps();

            $table->unique(['store_id', 'wilaya']);
            $table->index('workspace_id');
        });
        DB::statement('alter table store_delivery_rates add constraint store_delivery_rates_store_id_same_workspace foreign key (store_id, workspace_id) references stores (id, workspace_id) on delete cascade');
        DB::statement('alter table store_delivery_rates add constraint store_delivery_rates_valid check (fee >= 0 and wilaya > 0 and (days_min is null or days_max is null or days_min <= days_max))');
        RowSecurity::protect('store_delivery_rates');
        RowSecurity::publish('store_delivery_rates', 'exists (select 1 from stores where stores.id = store_id)');

        $this->grant();
        // Toutes les offres y donnent droit au depart ; l'administration le change dans ses offres
        DB::table('plans')->whereRaw("not jsonb_exists(features::jsonb, 'online_store')")
            ->update(['features' => DB::raw("(features::jsonb || '{\"online_store\": true}'::jsonb)::json")]);
    }

    public function down(): void
    {
        if (DB::table('stores')->exists()) {
            throw new RuntimeException('Des boutiques existent : restaurer plutot la sauvegarde d\'avant la migration.');
        }
        Schema::dropIfExists('store_delivery_rates');
        Schema::dropIfExists('stores');
        DB::table('plans')->update(['features' => DB::raw("(features::jsonb - 'online_store')::json")]);
        DB::table('permissions')->whereIn('name', array_keys(self::PERMISSIONS))->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        DB::statement('drop function app_market()');
        DB::statement(<<<'SQL'
            create or replace function app_workspace() returns uuid language sql stable parallel safe as
            $$ select nullif(nullif(current_setting('app.workspace_id', true), '*'), '')::uuid $$
            SQL);
    }

    /** Sur une base neuve, les roles n'existent pas encore : les donnees initiales accordent les memes droits. */
    private function grant(): void
    {
        $roles = DB::table('roles')->whereNull('workspace_id')->pluck('id', 'name');

        if ($roles->isEmpty()) {
            return;
        }
        foreach (self::PERMISSIONS as $name => [$description, $granted]) {
            $permission = (string) Str::uuid();
            DB::table('permissions')->insertOrIgnore([
                'id' => $permission, 'name' => $name, 'guard_name' => 'web', 'group' => 'market', 'description' => $description,
                'is_system' => true, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $permission = DB::table('permissions')->where('name', $name)->value('id');

            foreach (['owner', 'admin', ...$granted] as $role) {
                if ($roles->has($role)) {
                    DB::table('role_has_permissions')->insertOrIgnore(['role_id' => $roles[$role], 'permission_id' => $permission]);
                }
            }
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
