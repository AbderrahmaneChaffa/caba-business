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
        Schema::create('usage_tracking', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('subscription_id')->nullable();
            $table->string('metric'); // users, trips, products, ai_tokens, storage_mb, api_calls
            $table->bigInteger('current_value')->default(0);
            $table->bigInteger('limit_value')->nullable(); // null = unlimited
            $table->date('period_start');
            $table->date('period_end');
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('subscription_id')->references('id')->on('subscriptions')->onDelete('set null');
            $table->unique(['workspace_id', 'metric', 'period_start', 'period_end']);
            $table->index(['workspace_id', 'period_start', 'period_end']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('usage_tracking');
    }
};