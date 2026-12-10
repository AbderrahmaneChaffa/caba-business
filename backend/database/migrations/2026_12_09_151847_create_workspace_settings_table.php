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
        Schema::create('workspace_settings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id')->unique();
            $table->json('currency_settings')->nullable(); // rounding, display format
            $table->json('number_formats')->nullable(); // decimal separator, thousand separator
            $table->json('date_formats')->nullable(); // date, time, datetime formats
            $table->json('invoice_settings')->nullable(); // prefix, numbering, footer
            $table->json('email_templates')->nullable(); // custom email templates
            $table->json('notification_rules')->nullable(); // when to send notifications
            $table->json('integration_settings')->nullable(); // API keys, webhooks
            $table->json('ai_settings')->nullable(); // AI provider, quotas, prompts
            $table->json('custom_fields')->nullable(); // user-defined fields per module
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('workspace_settings');
    }
};