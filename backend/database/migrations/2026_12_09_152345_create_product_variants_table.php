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
        Schema::create('product_variants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('product_id');
            $table->string('code')->unique(); // SKU for variant
            $table->string('barcode')->nullable()->unique();
            $table->string('name');
            $table->json('attributes'); // {"color": "Red", "size": "L"}
            $table->uuid('base_unit_id');
            $table->uuid('purchase_unit_id')->nullable();
            $table->uuid('sale_unit_id')->nullable();
            $table->decimal('weight', 18, 6)->nullable();
            $table->decimal('volume', 18, 6)->nullable();
            $table->decimal('length', 18, 6)->nullable();
            $table->decimal('width', 18, 6)->nullable();
            $table->decimal('height', 18, 6)->nullable();
            $table->decimal('cost_price', 18, 6)->default(0); // base cost
            $table->decimal('sale_price', 18, 6)->default(0); // base sale price
            $table->decimal('min_stock_level', 18, 6)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('product_id')->references('id')->on('products')->onDelete('cascade');
            $table->foreign('base_unit_id')->references('id')->on('units')->onDelete('restrict');
            $table->foreign('purchase_unit_id')->references('id')->on('units')->onDelete('set null');
            $table->foreign('sale_unit_id')->references('id')->on('units')->onDelete('set null');
            $table->unique(['product_id', 'code']);
            $table->index(['product_id', 'is_active']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_variants');
    }
};