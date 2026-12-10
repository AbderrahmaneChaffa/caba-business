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
        Schema::create('profitability_snapshots', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->enum('snapshot_type', ['trip', 'product', 'variant', 'supplier', 'customer', 'period', 'category']);
            $table->uuid('entity_id')->nullable(); // trip_id, product_id, etc.
            $table->date('period_start');
            $table->date('period_end');
            $table->decimal('revenue', 18, 6)->default(0);
            $table->decimal('cogs', 18, 6)->default(0);
            $table->decimal('gross_profit', 18, 6)->default(0);
            $table->decimal('gross_margin_percentage', 18, 6)->default(0);
            $table->decimal('expenses', 18, 6)->default(0);
            $table->decimal('net_profit', 18, 6)->default(0);
            $table->decimal('net_margin_percentage', 18, 6)->default(0);
            $table->decimal('units_sold', 18, 6)->default(0);
            $table->decimal('avg_selling_price', 18, 6)->default(0);
            $table->decimal('avg_unit_cost', 18, 6)->default(0);
            $table->json('breakdown')->nullable(); // detailed breakdown
            $table->timestamp('calculated_at');
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->index(['workspace_id', 'snapshot_type', 'entity_id', 'period_start', 'period_end']);
            $table->index(['workspace_id', 'calculated_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('profitability_snapshots');
    }
};