<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Voyages : budget par categorie rattache a son espace, taux propres au voyage et code
 * reutilisable apres suppression.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trips', function (Blueprint $table) {
            $table->unique(['id', 'workspace_id']);
            $table->dropUnique(['workspace_id', 'code']);
        });
        DB::statement('CREATE UNIQUE INDEX trips_workspace_code_unique ON trips (workspace_id, code) WHERE deleted_at IS NULL');
        DB::statement('ALTER TABLE trips ADD CONSTRAINT trips_dates_ordered CHECK (return_date >= departure_date)');
        DB::statement('ALTER TABLE trips ADD CONSTRAINT trips_budget_not_negative CHECK (budget_amount >= 0)');

        Schema::table('trip_budgets', fn (Blueprint $table) => $table->uuid('workspace_id')->nullable()->after('id'));
        DB::statement('UPDATE trip_budgets b SET workspace_id = t.workspace_id FROM trips t WHERE t.id = b.trip_id');
        Schema::table('trip_budgets', function (Blueprint $table) {
            $table->uuid('workspace_id')->nullable(false)->change();
            $table->foreign(['trip_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('trips')->cascadeOnDelete();
        });

        // Taux valable pour un seul voyage
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->uuid('trip_id')->nullable()->after('workspace_id');
            $table->foreign(['trip_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('trips')->cascadeOnDelete();
            $table->index('trip_id');
        });
    }

    public function down(): void
    {
        Schema::table('exchange_rates', function (Blueprint $table) {
            $table->dropForeign(['trip_id', 'workspace_id']);
            $table->dropColumn('trip_id');
        });
        Schema::table('trip_budgets', function (Blueprint $table) {
            $table->dropForeign(['trip_id', 'workspace_id']);
            $table->dropColumn('workspace_id');
        });
        DB::statement('ALTER TABLE trips DROP CONSTRAINT trips_budget_not_negative');
        DB::statement('ALTER TABLE trips DROP CONSTRAINT trips_dates_ordered');
        DB::statement('DROP INDEX trips_workspace_code_unique');
        Schema::table('trips', function (Blueprint $table) {
            $table->unique(['workspace_id', 'code']);
            $table->dropUnique(['id', 'workspace_id']);
        });
    }
};
