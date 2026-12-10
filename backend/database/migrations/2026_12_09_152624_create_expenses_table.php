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
        Schema::create('expenses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('trip_id')->nullable();
            $table->uuid('expense_category_id');
            $table->uuid('currency_id');
            $table->uuid('exchange_rate_id')->nullable();
            $table->string('code')->unique(); // expense reference
            $table->string('vendor')->nullable();
            $table->string('vendor_invoice_number')->nullable();
            $table->date('expense_date');
            $table->decimal('amount', 18, 6); // in expense currency
            $table->decimal('amount_dzd', 18, 6); // in DZD
            $table->enum('allocation_type', ['direct', 'proportional_weight', 'proportional_value', 'proportional_quantity', 'proportional_volume', 'manual'])->default('direct');
            $table->json('allocation_rules')->nullable(); // for manual allocation
            $table->enum('status', ['draft', 'submitted', 'approved', 'rejected', 'allocated'])->default('draft');
            $table->text('description')->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->uuid('rejected_by')->nullable();
            $table->timestamp('rejected_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('trip_id')->references('id')->on('trips')->onDelete('set null');
            $table->foreign('expense_category_id')->references('id')->on('expense_categories')->onDelete('restrict');
            $table->foreign('currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('exchange_rate_id')->references('id')->on('exchange_rates')->onDelete('set null');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('approved_by')->references('id')->on('users')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'status', 'expense_date']);
            $table->index(['workspace_id', 'trip_id']);
            $table->index(['workspace_id', 'expense_category_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};