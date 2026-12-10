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
        Schema::create('voice_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('user_id');
            $table->string('audio_file_path')->nullable();
            $table->bigInteger('audio_file_size')->nullable();
            $table->string('audio_mime_type')->nullable();
            $table->integer('audio_duration_seconds')->nullable();
            $table->string('language', 5)->default('fr'); // fr, ar, en, mixed
            $table->text('transcript')->nullable(); // STT result
            $table->string('intent')->nullable(); // purchase, expense, sale, query
            $table->json('extracted_data')->nullable(); // structured extraction
            $table->enum('status', ['recording', 'transcribing', 'extracting', 'confirming', 'executing', 'completed', 'cancelled', 'error'])->default('recording');
            $table->json('confirmation_data')->nullable(); // user corrections
            $table->uuid('result_entity_type')->nullable(); // purchase, expense, sale
            $table->uuid('result_entity_id')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('user_id')->references('id')->on('users')->onDelete('restrict');
            $table->index(['workspace_id', 'user_id', 'created_at']);
            $table->index(['workspace_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('voice_sessions');
    }
};