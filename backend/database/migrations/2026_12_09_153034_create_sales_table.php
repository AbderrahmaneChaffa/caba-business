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
        Schema::create('sales', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('customer_id')->nullable(); // walk-in customer
            $table->uuid('trip_id')->nullable();
            $table->string('code')->unique(); // sale reference
            $table->enum('status', ['draft', 'confirmed', 'partial', 'delivered', 'cancelled', 'returned'])->default('draft');
            $table->date('sale_date');
            $table->date('delivery_date')->nullable();
            $table->uuid('currency_id');
            $table->uuid('exchange_rate_id')->nullable();
            $table->decimal('subtotal', 18, 6)->default(0);
            $table->decimal('discount_amount', 18, 6)->default(0);
            $table->decimal('tax_amount', 18, 6)->default(0);
            $table->decimal('shipping_cost', 18, 6)->default(0);
            $table->decimal('total_amount', 18, 6)->default(0);
            $table->decimal('total_amount_dzd', 18, 6)->default(0);
            $table->decimal('paid_amount', 18, 6)->default(0);
            $table->decimal('paid_amount_dzd', 18, 6)->default(0);
            $table->decimal('balance_due', 18, 6)->default(0);
            $table->decimal('balance_due_dzd', 18, 6)->default(0);
            $table->decimal('total_cogs', 18, 6)->default(0); // calculated
            $table->decimal('gross_profit', 18, 6)->default(0);
            $table->decimal('gross_margin_percentage', 18, 6)->default(0);
            $table->text('notes')->nullable();
            $table->text('internal_notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('customer_id')->references('id')->on('customers')->onDelete('set null');
            $table->foreign('trip_id')->references('id')->on('trips')->onDelete('set null');
            $table->foreign('currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('exchange_rate_id')->references('id')->on('exchange_rates')->onDelete('set null');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('approved_by')->references('id')->on('users')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'status', 'sale_date']);
            $table->index(['workspace_id', 'customer_id']);
            $table->index(['workspace_id', 'trip_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales');
    }
};