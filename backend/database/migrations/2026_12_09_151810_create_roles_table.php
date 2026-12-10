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
        Schema::create('roles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id')->nullable(); // null = global role
            $table->string('name'); // owner, admin, manager, staff, accountant
            $table->string('guard_name')->default('web');
            $table->text('description')->nullable();
            $table->boolean('is_default')->default(false); // system role
            $table->boolean('is_system')->default(false); // cannot be deleted
            $table->integer('level')->default(0); // hierarchy level
            $table->timestamps();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->unique(['workspace_id', 'name', 'guard_name']);
            $table->index(['workspace_id', 'guard_name']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};