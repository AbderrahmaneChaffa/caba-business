<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Achats : taux recopie sur l'achat, lignes et paiements rattaches a leur espace, annulation tracee.
 *
 * PostgreSQL verifie lui-meme les egalites entre sous-total, remise, frais, total, paye et reste.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchases', function (Blueprint $table) {
            // Taux fige : modifier ou supprimer un taux ne change aucun achat enregistre
            $table->decimal('exchange_rate', 18, 8)->default(1)->after('exchange_rate_id');
            $table->string('rate_origin', 20)->default('manual')->after('exchange_rate');
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 500)->nullable();

            $table->unique(['id', 'workspace_id']);
            $table->dropUnique(['workspace_id', 'code']);
            $table->dropForeign(['trip_id']);
            $table->dropForeign(['supplier_id']);
            // Un voyage ou un fournisseur qui a des achats ne se supprime pas
            $table->foreign(['trip_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('trips')->restrictOnDelete();
            $table->foreign(['supplier_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('suppliers')->restrictOnDelete();
        });
        DB::statement('CREATE UNIQUE INDEX purchases_workspace_code_unique ON purchases (workspace_id, code) WHERE deleted_at IS NULL');
        DB::statement(<<<'SQL'
            ALTER TABLE purchases
                ADD CONSTRAINT purchases_amounts_not_negative CHECK (exchange_rate > 0 AND subtotal >= 0 AND discount_amount >= 0
                    AND tax_amount >= 0 AND shipping_cost >= 0 AND customs_duty >= 0 AND other_charges >= 0
                    AND total_amount >= 0 AND paid_amount >= 0 AND balance_due >= 0),
                ADD CONSTRAINT purchases_total_exact CHECK (total_amount = subtotal - discount_amount + tax_amount + shipping_cost + customs_duty + other_charges),
                ADD CONSTRAINT purchases_balance_exact CHECK (balance_due = total_amount - paid_amount)
            SQL);

        Schema::table('purchase_items', function (Blueprint $table) {
            $table->uuid('workspace_id')->nullable()->after('id');
            $table->string('price_basis', 10)->default('unit')->after('unit_price'); // prix par unite achetee, par unite de base, ou de toute la ligne
            $table->decimal('charges_share', 18, 6)->default(0)->after('line_total'); // part de la remise globale et des frais du fournisseur
        });
        Schema::table('purchase_payments', function (Blueprint $table) {
            $table->uuid('workspace_id')->nullable()->after('id');
            $table->decimal('exchange_rate', 18, 8)->default(1)->after('exchange_rate_id');
            $table->decimal('settled_amount', 18, 6)->default(0)->after('amount_dzd'); // montant deduit, dans la devise de l'achat
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 500)->nullable();
        });

        foreach (['purchase_items', 'purchase_payments'] as $name) {
            DB::statement("UPDATE {$name} c SET workspace_id = p.workspace_id FROM purchases p WHERE p.id = c.purchase_id");
            Schema::table($name, function (Blueprint $table) {
                $table->uuid('workspace_id')->nullable(false)->change();
                $table->unique(['id', 'workspace_id']);
                $table->foreign(['purchase_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchases')->cascadeOnDelete();
            });
        }
        Schema::table('purchase_items', function (Blueprint $table) {
            $table->foreign(['product_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('products')->restrictOnDelete();
            $table->index(['product_id', 'purchase_id']);
        });
        DB::statement("ALTER TABLE purchase_items ADD CONSTRAINT purchase_items_valid CHECK (quantity > 0 AND quantity_base > 0 AND unit_price >= 0 AND line_total >= 0 AND line_total_dzd >= 0 AND price_basis IN ('unit', 'base', 'total'))");
        DB::statement('ALTER TABLE purchase_payments ADD CONSTRAINT purchase_payments_positive CHECK (amount > 0 AND exchange_rate > 0 AND amount_dzd >= 0 AND settled_amount > 0)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE purchase_payments DROP CONSTRAINT purchase_payments_positive');
        DB::statement('ALTER TABLE purchase_items DROP CONSTRAINT purchase_items_valid');
        Schema::table('purchase_items', function (Blueprint $table) {
            $table->dropForeign(['product_id', 'workspace_id']);
            $table->dropIndex(['product_id', 'purchase_id']);
        });
        foreach (['purchase_items', 'purchase_payments'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropForeign(['purchase_id', 'workspace_id']);
                $table->dropUnique(['id', 'workspace_id']);
            });
        }
        Schema::table('purchase_payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cancelled_by');
            $table->dropColumn(['workspace_id', 'exchange_rate', 'settled_amount', 'cancelled_at', 'cancel_reason']);
        });
        Schema::table('purchase_items', fn (Blueprint $table) => $table->dropColumn(['workspace_id', 'price_basis', 'charges_share']));
        DB::statement('ALTER TABLE purchases DROP CONSTRAINT purchases_balance_exact, DROP CONSTRAINT purchases_total_exact, DROP CONSTRAINT purchases_amounts_not_negative');
        DB::statement('DROP INDEX purchases_workspace_code_unique');
        Schema::table('purchases', function (Blueprint $table) {
            $table->dropForeign(['supplier_id', 'workspace_id']);
            $table->dropForeign(['trip_id', 'workspace_id']);
            $table->foreign('supplier_id')->references('id')->on('suppliers')->restrictOnDelete();
            $table->foreign('trip_id')->references('id')->on('trips')->nullOnDelete();
            $table->unique(['workspace_id', 'code']);
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropConstrainedForeignId('cancelled_by');
            $table->dropColumn(['exchange_rate', 'rate_origin', 'cancelled_at', 'cancel_reason']);
        });
    }
};
