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
        Schema::create('trips', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->string('code')->unique(); // trip reference
            $table->string('name');
            $table->text('description')->nullable();
            $table->enum('status', ['planned', 'in_progress', 'completed', 'cancelled'])->default('planned');
            $table->date('departure_date')->nullable();
            $table->date('return_date')->nullable();
            $table->string('departure_city')->nullable();
            $table->string('destination_city')->nullable();
            $table->string('destination_country', 2)->nullable();
            $table->uuid('currency_id');
            $table->uuid('exchange_rate_id')->nullable(); // rate used for this trip
            $table->decimal('budget_amount', 18, 6)->default(0);
            $table->decimal('actual_cost', 18, 6)->default(0);
            $table->decimal('total_purchases', 18, 6)->default(0);
            $table->decimal('total_expenses', 18, 6)->default(0);
            $table->decimal('total_sales', 18, 6)->default(0);
            $table->decimal('profit', 18, 6)->default(0);
            $table->decimal('margin_percentage', 18, 6)->default(0);
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('exchange_rate_id')->references('id')->on('exchange_rates')->onDelete('set null');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('approved_by')->references('id')->on('users')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'status', 'departure_date']);
            $table->index(['workspace_id', 'created_by']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('trips');
    }
};