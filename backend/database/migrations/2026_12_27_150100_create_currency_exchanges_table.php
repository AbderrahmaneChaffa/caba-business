<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Carnet de change : argent remis, argent recu, taux qui en resulte.
 *
 * Une operation enregistree ne se modifie pas et ne s'efface pas : elle s'annule.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('currency_exchanges', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('trip_id')->nullable();
            $table->string('code', 50);
            $table->date('exchange_date');
            $table->foreignUuid('paid_currency_id')->constrained('currencies')->restrictOnDelete();
            $table->decimal('paid_amount', 18, 6);
            $table->decimal('paid_rate', 18, 8); // dinars pour une unite de la devise remise (1 pour le dinar)
            $table->decimal('amount_dzd', 18, 6);
            $table->foreignUuid('received_currency_id')->constrained('currencies')->restrictOnDelete();
            $table->decimal('received_amount', 18, 6);
            $table->decimal('effective_rate', 18, 8); // dinars reellement payes pour une unite recue
            $table->decimal('official_rate', 18, 8)->nullable(); // releve au moment de l'operation
            $table->string('provider', 150)->nullable();
            $table->text('notes')->nullable();
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 500)->nullable();
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'exchange_date']);
            $table->index(['trip_id', 'received_currency_id']);
            // Un voyage qui a des operations ne se supprime pas
            $table->foreign(['trip_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('trips')->restrictOnDelete();
        });
        DB::statement('ALTER TABLE currency_exchanges ADD CONSTRAINT currency_exchanges_amounts_positive CHECK (paid_amount > 0 AND received_amount > 0 AND paid_rate > 0 AND amount_dzd > 0 AND effective_rate > 0 AND official_rate > 0)');
        DB::statement('ALTER TABLE currency_exchanges ADD CONSTRAINT currency_exchanges_distinct_currencies CHECK (paid_currency_id <> received_currency_id)');
    }

    public function down(): void
    {
        Schema::dropIfExists('currency_exchanges');
    }
};
