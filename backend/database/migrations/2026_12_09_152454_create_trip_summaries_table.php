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
        Schema::create('trip_summaries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('trip_id')->unique();
            $table->integer('total_products')->default(0);
            $table->integer('total_variants')->default(0);
            $table->decimal('total_quantity_purchased', 18, 6)->default(0);
            $table->decimal('total_quantity_sold', 18, 6)->default(0);
            $table->decimal('total_quantity_remaining', 18, 6)->default(0);
            $table->decimal('total_cogs', 18, 6)->default(0);
            $table->decimal('total_revenue', 18, 6)->default(0);
            $table->decimal('gross_profit', 18, 6)->default(0);
            $table->decimal('gross_margin_percentage', 18, 6)->default(0);
            $table->decimal('total_expenses', 18, 6)->default(0);
            $table->decimal('net_profit', 18, 6)->default(0);
            $table->decimal('net_margin_percentage', 18, 6)->default(0);
            $table->json('category_breakdown')->nullable();
            $table->json('supplier_breakdown')->nullable();
            $table->json('currency_breakdown')->nullable();
            $table->timestamp('calculated_at');
            $table->timestamps();

            $table->foreign('trip_id')->references('id')->on('trips')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('trip_summaries');
    }
};