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
        Schema::create('inventory_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('warehouse_id');
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->uuid('purchase_item_id')->nullable(); // link to purchase for FIFO
            $table->string('batch_number')->nullable(); // manual batch number
            $table->date('received_date');
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity_received', 18, 6); // in base unit
            $table->decimal('quantity_remaining', 18, 6); // in base unit
            $table->decimal('unit_cost', 18, 6); // in DZD per base unit
            $table->decimal('unit_cost_currency', 18, 6)->nullable(); // in original currency
            $table->uuid('currency_id')->nullable();
            $table->uuid('exchange_rate_id')->nullable();
            $table->decimal('wac_unit_cost', 18, 6)->nullable(); // weighted average cost
            $table->enum('status', ['active', 'depleted', 'expired', 'damaged'])->default('active');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('warehouse_id')->references('id')->on('warehouses')->onDelete('restrict');
            $table->foreign('product_id')->references('id')->on('products')->onDelete('restrict');
            $table->foreign('variant_id')->references('id')->on('product_variants')->onDelete('set null');
            $table->foreign('purchase_item_id')->references('id')->on('purchase_items')->onDelete('set null');
            $table->foreign('currency_id')->references('id')->on('currencies')->onDelete('set null');
            $table->foreign('exchange_rate_id')->references('id')->on('exchange_rates')->onDelete('set null');
            $table->unique(['workspace_id', 'batch_number']);
            $table->index(['workspace_id', 'product_id', 'variant_id', 'status', 'received_date']);
            $table->index(['workspace_id', 'warehouse_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('inventory_batches');
    }
};