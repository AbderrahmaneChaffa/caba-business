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
        Schema::create('units', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id')->nullable(); // null = global default
            $table->string('name'); // Piece, Carton, Box, KG, L, M, etc.
            $table->string('symbol'); // pcs, ctn, box, kg, l, m
            $table->string('symbol_native')->nullable(); // Arabic symbol
            $table->enum('type', ['count', 'weight', 'volume', 'length', 'area'])->default('count');
            $table->decimal('base_factor', 18, 8)->default(1); // conversion to base unit (1 for base)
            $table->uuid('base_unit_id')->nullable(); // reference to base unit
            $table->boolean('is_base')->default(false);
            $table->boolean('is_default')->default(false); // system default
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->unique(['workspace_id', 'symbol']);
            $table->index(['workspace_id', 'type', 'is_active', 'sort_order']);
            $table->index(['base_unit_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('units');
    }
};