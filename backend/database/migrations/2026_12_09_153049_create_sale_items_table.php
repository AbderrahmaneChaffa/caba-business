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
        Schema::create('sale_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('sale_id');
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->uuid('unit_id'); // sale unit
            $table->decimal('quantity', 18, 6); // in sale unit
            $table->decimal('quantity_base', 18, 6); // in base unit
            $table->decimal('unit_price', 18, 6); // in sale currency
            $table->decimal('discount_percentage', 18, 6)->default(0);
            $table->decimal('discount_amount', 18, 6)->default(0);
            $table->decimal('tax_percentage', 18, 6)->default(0);
            $table->decimal('tax_amount', 18, 6)->default(0);
            $table->decimal('line_total', 18, 6)->default(0); // in sale currency
            $table->decimal('line_total_dzd', 18, 6)->default(0); // in DZD
            $table->decimal('unit_cost', 18, 6)->nullable(); // COGS per unit (FIFO/WAC)
            $table->decimal('total_cost', 18, 6)->nullable(); // total COGS
            $table->decimal('gross_profit', 18, 6)->nullable();
            $table->decimal('gross_margin_percentage', 18, 6)->nullable();
            $table->integer('sort_order')->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('sale_id')->references('id')->on('sales')->onDelete('cascade');
            $table->foreign('product_id')->references('id')->on('products')->onDelete('restrict');
            $table->foreign('variant_id')->references('id')->on('product_variants')->onDelete('set null');
            $table->foreign('unit_id')->references('id')->on('units')->onDelete('restrict');
            $table->index(['sale_id', 'sort_order']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sale_items');
    }
};