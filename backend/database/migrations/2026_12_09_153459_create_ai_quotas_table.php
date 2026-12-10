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
        Schema::create('ai_quotas', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id')->unique();
            $table->bigInteger('monthly_token_limit')->default(100000);
            $table->bigInteger('monthly_tokens_used')->default(0);
            $table->bigInteger('daily_token_limit')->default(10000);
            $table->bigInteger('daily_tokens_used')->default(0);
            $table->date('monthly_period_start');
            $table->date('daily_period_start');
            $table->boolean('alert_sent_80')->default(false);
            $table->boolean('alert_sent_95')->default(false);
            $table->boolean('alert_sent_100')->default(false);
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ai_quotas');
    }
};