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
        Schema::create('price_suggestions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('product_id');
            $table->uuid('variant_id')->nullable();
            $table->decimal('landed_cost_per_unit', 18, 6); // in DZD
            $table->json('margin_tiers'); // [{"tier": "economy", "margin": 15, "price": 115}, ...]
            $table->json('custom_tiers')->nullable(); // user-defined tiers
            $table->decimal('suggested_price', 18, 6)->nullable(); // recommended
            $table->decimal('rounded_price', 18, 6)->nullable(); // rounded to nearest 50 DZD
            $table->enum('rounding_method', ['none', 'nearest_50', 'nearest_100', 'psychological'])->default('nearest_50');
            $table->json('simulation')->nullable(); // multi-unit simulation
            $table->timestamp('generated_at');
            $table->uuid('generated_by')->nullable();
            $table->boolean('accepted')->default(false);
            $table->uuid('accepted_by')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('product_id')->references('id')->on('products')->onDelete('cascade');
            $table->foreign('variant_id')->references('id')->on('product_variants')->onDelete('cascade');
            $table->foreign('generated_by')->references('id')->on('users')->onDelete('set null');
            $table->foreign('accepted_by')->references('id')->on('users')->onDelete('set null');
            $table->index(['workspace_id', 'product_id', 'variant_id', 'generated_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('price_suggestions');
    }
};