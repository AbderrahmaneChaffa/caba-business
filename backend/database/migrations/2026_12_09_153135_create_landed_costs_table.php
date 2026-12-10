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
        Schema::create('landed_costs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('purchase_id');
            $table->uuid('purchase_item_id');
            $table->decimal('product_cost', 18, 6)->default(0); // base product cost
            $table->decimal('freight_cost', 18, 6)->default(0); // shipping
            $table->decimal('customs_duty', 18, 6)->default(0);
            $table->decimal('insurance', 18, 6)->default(0);
            $table->decimal('handling', 18, 6)->default(0);
            $table->decimal('other_charges', 18, 6)->default(0);
            $table->decimal('total_landed_cost', 18, 6)->default(0); // sum of all
            $table->decimal('quantity_base', 18, 6)->default(0);
            $table->decimal('landed_cost_per_unit', 18, 6)->default(0); // total / quantity
            $table->decimal('landed_cost_per_unit_dzd', 18, 6)->default(0);
            $table->enum('allocation_method', ['weight', 'value', 'quantity', 'volume', 'manual'])->default('value');
            $table->json('allocation_details')->nullable();
            $table->timestamp('calculated_at');
            $table->uuid('calculated_by');
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('purchase_id')->references('id')->on('purchases')->onDelete('cascade');
            $table->foreign('purchase_item_id')->references('id')->on('purchase_items')->onDelete('cascade');
            $table->foreign('calculated_by')->references('id')->on('users')->onDelete('restrict');
            $table->unique(['purchase_item_id']);
            $table->index(['workspace_id', 'calculated_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('landed_costs');
    }
};