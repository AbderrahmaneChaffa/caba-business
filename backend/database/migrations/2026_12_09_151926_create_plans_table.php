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
        Schema::create('plans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name'); // Free, Starter, Pro, Business
            $table->string('slug')->unique(); // free, starter, pro, business
            $table->text('description')->nullable();
            $table->decimal('price_monthly', 18, 6)->default(0); // in DZD
            $table->decimal('price_yearly', 18, 6)->default(0); // in DZD
            $table->string('currency', 3)->default('DZD');
            $table->integer('trial_days')->default(0);
            $table->json('limits')->nullable(); // max_users, max_trips, max_products, max_ai_tokens, etc.
            $table->json('features')->nullable(); // enabled features
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->index(['is_active', 'sort_order']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('plans');
    }
};