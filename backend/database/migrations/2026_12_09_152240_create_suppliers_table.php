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
        Schema::create('suppliers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->string('code')->unique(); // supplier code
            $table->string('name');
            $table->string('trade_name')->nullable(); // commercial name
            $table->text('address')->nullable();
            $table->string('city')->nullable();
            $table->string('country', 2)->default('CN'); // ISO country code
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('website')->nullable();
            $table->string('tax_id')->nullable(); // tax identification number
            $table->string('payment_terms')->nullable(); // e.g., "30 days", "50% advance"
            $table->uuid('preferred_currency_id')->nullable();
            $table->uuid('preferred_payment_method_id')->nullable();
            $table->decimal('credit_limit', 18, 6)->nullable();
            $table->decimal('current_balance', 18, 6)->default(0); // owed to supplier
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('preferred_currency_id')->references('id')->on('currencies')->onDelete('set null');
            $table->foreign('preferred_payment_method_id')->references('id')->on('payment_methods')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'is_active', 'name']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('suppliers');
    }
};