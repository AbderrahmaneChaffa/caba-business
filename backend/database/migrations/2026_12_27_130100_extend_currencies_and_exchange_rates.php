<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Devises propres a un espace, et plusieurs taux reels par jour : on change de l'argent
 * plusieurs fois dans la meme journee, a des taux differents.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('currencies', function (Blueprint $table) {
            $table->foreignUuid('workspace_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $table->dropUnique(['code']);
        });
        DB::statement('CREATE UNIQUE INDEX currencies_global_code_unique ON currencies (code) WHERE workspace_id IS NULL');
        DB::statement('CREATE UNIQUE INDEX currencies_workspace_code_unique ON currencies (workspace_id, code) WHERE workspace_id IS NOT NULL');

        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->string('source', 100)->nullable()->after('rate_date');
            $table->dropUnique(['workspace_id', 'from_currency_id', 'to_currency_id', 'rate_type', 'rate_date']);
            $table->index(['workspace_id', 'from_currency_id', 'rate_date', 'created_at'], 'exchange_rates_lookup_index');
        });
        // Le taux officiel, lui, est unique pour une date
        DB::statement("CREATE UNIQUE INDEX exchange_rates_official_unique ON exchange_rates (workspace_id, from_currency_id, to_currency_id, rate_date) WHERE rate_type = 'official'");
        DB::statement('ALTER TABLE exchange_rates ADD CONSTRAINT exchange_rates_rate_positive CHECK (rate > 0)');
        DB::statement('ALTER TABLE exchange_rates ADD CONSTRAINT exchange_rates_distinct_currencies CHECK (from_currency_id <> to_currency_id)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE exchange_rates DROP CONSTRAINT exchange_rates_distinct_currencies');
        DB::statement('ALTER TABLE exchange_rates DROP CONSTRAINT exchange_rates_rate_positive');
        DB::statement('DROP INDEX exchange_rates_official_unique');
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->dropIndex('exchange_rates_lookup_index');
            $table->unique(['workspace_id', 'from_currency_id', 'to_currency_id', 'rate_type', 'rate_date']);
            $table->dropColumn('source');
        });

        DB::statement('DROP INDEX currencies_workspace_code_unique');
        DB::statement('DROP INDEX currencies_global_code_unique');
        Schema::table('currencies', function (Blueprint $table) {
            $table->dropConstrainedForeignId('workspace_id');
            $table->unique('code');
        });
    }
};
