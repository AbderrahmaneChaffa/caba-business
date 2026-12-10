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
        Schema::create('currencies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 3)->unique(); // ISO 4217: DZD, USD, EUR, CNY, TRY, GBP, SAR
            $table->string('name'); // Algerian Dinar, US Dollar, Euro, etc.
            $table->string('symbol')->nullable(); // DA, $, €, ¥, ₺, £, ر.س
            $table->string('symbol_native')->nullable(); // د.ج, $, €, etc.
            $table->integer('decimal_places')->default(2);
            $table->string('thousands_separator', 1)->default(',');
            $table->string('decimal_separator', 1)->default('.');
            $table->boolean('symbol_first')->default(false);
            $table->boolean('is_base')->default(false); // DZD is base
            $table->boolean('is_active')->default(true);
            $table->boolean('is_custom')->default(false);
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->index(['is_active', 'is_base', 'sort_order']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('currencies');
    }
};