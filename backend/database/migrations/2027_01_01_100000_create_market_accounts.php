<?php

use App\Support\RowSecurity;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Comptes d'acheteurs de Caba Market. Un acheteur est un compte ordinaire, sans espace de travail ; il lit ses
 * commandes et ses adresses, et la base ne lui montre celles de personne d'autre. Les comptes existants restent
 * des comptes de commercants.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Quatrieme portee, « buyer:<compte> » : ni un espace, ni un visiteur, ni toute la plateforme
        DB::statement(<<<'SQL'
            create or replace function app_workspace() returns uuid language sql stable parallel safe as
            $$ select case when current_setting('app.workspace_id', true) like 'buyer:%' then null
                else nullif(nullif(nullif(current_setting('app.workspace_id', true), '*'), 'market'), '')::uuid end $$
            SQL);
        DB::statement(<<<'SQL'
            create or replace function app_buyer() returns uuid language sql stable parallel safe as
            $$ select case when current_setting('app.workspace_id', true) like 'buyer:%'
                then substr(current_setting('app.workspace_id', true), 7)::uuid end $$
            SQL);

        // Dit seulement ou la personne arrive en se connectant : aucun droit n'en depend
        Schema::table('users', function (Blueprint $table) {
            $table->string('account', 10)->default('merchant');
        });
        DB::statement("alter table users add constraint users_account_check check (account in ('merchant', 'customer'))");

        Schema::create('customer_addresses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('label', 40)->nullable();
            $table->string('contact_name', 120);
            $table->string('contact_phone', 30);
            $table->unsignedSmallInteger('wilaya');
            $table->string('commune', 80)->nullable();
            $table->string('address', 255);
            $table->boolean('is_default')->default(false);
            $table->timestamps();

            $table->index('user_id');
        });
        DB::statement('create unique index customer_addresses_one_default on customer_addresses (user_id) where is_default');
        RowSecurity::ownedByBuyer('customer_addresses');
        RowSecurity::showToBuyer('market_orders');
    }

    public function down(): void
    {
        if (DB::table('customer_addresses')->exists() || DB::table('users')->where('account', 'customer')->exists()) {
            throw new RuntimeException('Des comptes d\'acheteurs existent : restaurer plutot la sauvegarde d\'avant la migration.');
        }
        DB::statement('drop policy buyer_rows on market_orders');
        Schema::dropIfExists('customer_addresses');
        DB::statement('alter table users drop constraint users_account_check');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('account'));
        DB::statement('drop function app_buyer()');
        DB::statement(<<<'SQL'
            create or replace function app_workspace() returns uuid language sql stable parallel safe as
            $$ select nullif(nullif(nullif(current_setting('app.workspace_id', true), '*'), 'market'), '')::uuid $$
            SQL);
    }
};
