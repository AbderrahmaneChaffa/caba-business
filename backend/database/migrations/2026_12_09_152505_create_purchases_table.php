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
        Schema::create('purchases', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('workspace_id');
            $table->uuid('trip_id')->nullable();
            $table->uuid('supplier_id');
            $table->string('code')->unique(); // purchase reference
            $table->string('supplier_invoice_number')->nullable();
            $table->enum('status', ['draft', 'ordered', 'partial', 'received', 'cancelled'])->default('draft');
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->date('received_date')->nullable();
            $table->uuid('currency_id');
            $table->uuid('exchange_rate_id')->nullable();
            $table->decimal('subtotal', 18, 6)->default(0);
            $table->decimal('discount_amount', 18, 6)->default(0);
            $table->decimal('tax_amount', 18, 6)->default(0);
            $table->decimal('shipping_cost', 18, 6)->default(0);
            $table->decimal('customs_duty', 18, 6)->default(0);
            $table->decimal('other_charges', 18, 6)->default(0);
            $table->decimal('total_amount', 18, 6)->default(0);
            $table->decimal('total_amount_dzd', 18, 6)->default(0); // converted to DZD
            $table->decimal('paid_amount', 18, 6)->default(0);
            $table->decimal('paid_amount_dzd', 18, 6)->default(0);
            $table->decimal('balance_due', 18, 6)->default(0);
            $table->decimal('balance_due_dzd', 18, 6)->default(0);
            $table->text('notes')->nullable();
            $table->text('internal_notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('workspace_id')->references('id')->on('workspaces')->onDelete('cascade');
            $table->foreign('trip_id')->references('id')->on('trips')->onDelete('set null');
            $table->foreign('supplier_id')->references('id')->on('suppliers')->onDelete('restrict');
            $table->foreign('currency_id')->references('id')->on('currencies')->onDelete('restrict');
            $table->foreign('exchange_rate_id')->references('id')->on('exchange_rates')->onDelete('set null');
            $table->foreign('created_by')->references('id')->on('users')->onDelete('restrict');
            $table->foreign('approved_by')->references('id')->on('users')->onDelete('set null');
            $table->unique(['workspace_id', 'code']);
            $table->index(['workspace_id', 'status', 'order_date']);
            $table->index(['workspace_id', 'supplier_id']);
            $table->index(['workspace_id', 'trip_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchases');
    }
};