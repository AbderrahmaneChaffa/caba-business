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
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('warehouse_id');
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->uuid('batch_id')->nullable(); // for FIFO
            $table->enum('type', ['in', 'out', 'transfer_in', 'transfer_out', 'adjustment', 'return']);
            $table->enum('source_type', ['purchase', 'sale', 'transfer', 'adjustment', 'return', 'production', 'other']);
            $table->uuid('source_id')->nullable(); // purchase_id, sale_id, transfer_id, adjustment_id
            $table->decimal('quantity', 18, 6); // in base unit, positive for in, negative for out
            $table->decimal('quantity_before', 18, 6);
            $table->decimal('quantity_after', 18, 6);
            $table->decimal('unit_cost', 18, 6)->nullable(); // for out movements (COGS)
            $table->decimal('total_cost', 18, 6)->nullable();
            $table->text('reason')->nullable();
            $table->uuid('created_by');
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('warehouse_id')->references('id')->on('warehouses')->onDelete('restrict');
            $table->foreign('product_id')->references('id')->on('products')->onDelete('restrict');
            $table->foreign('variant_id')->references('id')->on('product_variants')->onDelete('set null');
            $table->foreign('batch_id')->references('id')->on('inventory_batches')->onDelete('set null');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('restrict');
            $table->index(['workspace_id', 'product_id', 'variant_id', 'created_at']);
            $table->index(['workspace_id', 'warehouse_id', 'created_at']);
            $table->index(['source_type', 'source_id']);
            $table->index(['workspace_id', 'type', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};