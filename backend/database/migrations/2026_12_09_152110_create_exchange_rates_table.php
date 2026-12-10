<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('exchange_rates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('from_currency_id');
            $table->uuid('to_currency_id');
            $table->enum('rate_type', ['official', 'actual', 'custom', 'transaction']);
            $table->decimal('rate', 18, 8); // 1 from_currency = rate to_currency
            $table->date('rate_date');
            $table->uuid('source_id')->nullable(); // for transaction rates, link to purchase/expense/sale
            $table->string('source_type')->nullable(); // purchase, expense, sale
            $table->text('notes')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('from_currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('to_currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('set null');
            $table->unique(['workspace_id', 'from_currency_id', 'to_currency_id', 'rate_type', 'rate_date']);
            $table->index(['workspace_id', 'rate_date', 'rate_type']);
            $table->index(['source_type', 'source_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('exchange_rates');
    }
};