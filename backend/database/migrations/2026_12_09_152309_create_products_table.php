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
        Schema::create('products', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->string('code')->unique(); // SKU
            $table->string('barcode')->nullable()->unique();
            $table->string('name');
            $table->string('name_ar')->nullable(); // Arabic name
            $table->string('name_fr')->nullable(); // French name
            $table->text('description')->nullable();
            $table->uuid('category_id')->nullable(); // product category
            $table->uuid('brand_id')->nullable(); // brand
            $table->uuid('base_unit_id'); // base unit (pieces)
            $table->uuid('purchase_unit_id')->nullable(); // unit for purchasing (carton)
            $table->uuid('sale_unit_id')->nullable(); // unit for selling (piece)
            $table->decimal('weight', 18, 6)->nullable(); // per base unit
            $table->decimal('volume', 18, 6)->nullable(); // per base unit
            $table->decimal('length', 18, 6)->nullable();
            $table->decimal('width', 18, 6)->nullable();
            $table->decimal('height', 18, 6)->nullable();
            $table->enum('costing_method', ['FIFO', 'WAC'])->default('FIFO');
            $table->decimal('min_stock_level', 18, 6)->default(0);
            $table->decimal('max_stock_level', 18, 6)->nullable();
            $table->decimal('reorder_point', 18, 6)->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_sellable')->default(true);
            $table->boolean('is_purchasable')->default(true);
            $table->boolean('track_inventory')->default(true);
            $table->json('attributes')->nullable(); // custom attributes (color, size, etc.)
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('base_unit_id')->references('id')->on('units')->onDelete('restrict');
            $table->foreign('purchase_unit_id')->references('id')->on('units')->onDelete('set null');
            $table->foreign('sale_unit_id')->references('id')->on('units')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'is_active', 'is_sellable']);
            $table->index(['workspace_id', 'category_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};