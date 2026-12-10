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
        Schema::create('ai_prompts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id')->nullable(); // null = global default
            $table->string('name');
            $table->string('slug')->unique();
            $table->enum('type', ['system', 'extraction', 'voice_intent', 'query', 'ocr']);
            $table->text('prompt_template');
            $table->json('variables')->nullable(); // expected variables
            $table->json('response_schema')->nullable(); // expected JSON schema
            $table->string('model')->default('nvidia/nemotron-3-ultra-550b-a55b');
            $table->decimal('temperature', 3, 2)->default(0.10);
            $table->integer('max_tokens')->default(4000);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_default')->default(false);
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->unique(['workspace_id', 'slug']);
            $table->index(['workspace_id', 'type', 'is_active']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('ai_prompts');
    }
};