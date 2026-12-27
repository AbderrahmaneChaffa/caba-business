<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Depenses : taux recopie, achat concerne, estimation, annulation tracee, et parts rattachees a chaque
 * ligne d'achat. La table etait vide : aucun ecran ne permettait encore d'y ecrire.
 */
return new class extends Migration
{
    private const STATUSES = "'submitted', 'approved', 'rejected', 'cancelled'";

    private const METHODS = "'none', 'proportional_value', 'proportional_quantity', 'proportional_weight', 'proportional_volume', 'manual'";

    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->uuid('purchase_id')->nullable()->after('trip_id'); // depense propre a un achat ; sinon partagee par le voyage
            $table->decimal('exchange_rate', 18, 8)->default(1)->after('exchange_rate_id');
            $table->string('rate_origin', 20)->default('manual')->after('exchange_rate');
            $table->boolean('is_estimated')->default(false)->after('amount_dzd');
            $table->string('allocation_issue', 30)->nullable()->after('allocation_rules'); // pourquoi elle n'est pas repartie
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason', 500)->nullable();

            $table->unique(['id', 'workspace_id']);
            $table->dropUnique(['workspace_id', 'code']);
            $table->dropForeign(['trip_id']);
            $table->foreign(['trip_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('trips')->restrictOnDelete();
            $table->foreign(['purchase_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchases')->restrictOnDelete();
            $table->index('purchase_id');
        });
        DB::statement('ALTER TABLE expenses DROP CONSTRAINT expenses_status_check, DROP CONSTRAINT expenses_allocation_type_check');
        DB::statement("ALTER TABLE expenses ALTER COLUMN status SET DEFAULT 'submitted', ALTER COLUMN allocation_type SET DEFAULT 'none'");
        DB::statement("UPDATE expenses SET allocation_type = 'none' WHERE allocation_type = 'direct'");
        DB::statement("UPDATE expenses SET status = CASE status WHEN 'draft' THEN 'submitted' WHEN 'allocated' THEN 'approved' ELSE status END");
        DB::statement('ALTER TABLE expenses
            ADD CONSTRAINT expenses_status_check CHECK (status IN (' . self::STATUSES . ')),
            ADD CONSTRAINT expenses_allocation_type_check CHECK (allocation_type IN (' . self::METHODS . ')),
            ADD CONSTRAINT expenses_amounts_positive CHECK (amount > 0 AND exchange_rate > 0 AND amount_dzd >= 0)');
        DB::statement('CREATE UNIQUE INDEX expenses_workspace_code_unique ON expenses (workspace_id, code) WHERE deleted_at IS NULL');

        Schema::table('expense_allocations', function (Blueprint $table) {
            $table->uuid('workspace_id')->nullable()->after('id');
            $table->decimal('basis', 24, 6)->default(0)->after('purchase_item_id'); // valeur, quantite, poids ou volume qui a servi au partage
        });
        DB::statement('DELETE FROM expense_allocations WHERE purchase_item_id IS NULL');
        DB::statement('UPDATE expense_allocations a SET workspace_id = e.workspace_id FROM expenses e WHERE e.id = a.expense_id');
        Schema::table('expense_allocations', function (Blueprint $table) {
            $table->uuid('workspace_id')->nullable(false)->change();
            $table->uuid('purchase_item_id')->nullable(false)->change();
            $table->dropForeign(['purchase_id']);
            $table->dropForeign(['purchase_item_id']);
            $table->dropColumn('purchase_id'); // celui de la ligne : le recopier permettrait une contradiction
            $table->foreign(['expense_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('expenses')->cascadeOnDelete();
            $table->foreign(['purchase_item_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchase_items')->cascadeOnDelete();
            $table->unique(['expense_id', 'purchase_item_id']);
        });
        DB::statement('ALTER TABLE expense_allocations ADD CONSTRAINT expense_allocations_not_negative CHECK (allocated_amount >= 0)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE expense_allocations DROP CONSTRAINT expense_allocations_not_negative');
        Schema::table('expense_allocations', function (Blueprint $table) {
            $table->dropUnique(['expense_id', 'purchase_item_id']);
            $table->dropForeign(['purchase_item_id', 'workspace_id']);
            $table->dropForeign(['expense_id', 'workspace_id']);
            $table->foreignUuid('purchase_id')->nullable()->constrained()->nullOnDelete();
            $table->uuid('purchase_item_id')->nullable()->change();
            $table->foreign('purchase_item_id')->references('id')->on('purchase_items')->nullOnDelete();
            $table->dropColumn(['workspace_id', 'basis']);
        });
        DB::statement('DROP INDEX expenses_workspace_code_unique');
        DB::statement('ALTER TABLE expenses DROP CONSTRAINT expenses_status_check, DROP CONSTRAINT expenses_allocation_type_check, DROP CONSTRAINT expenses_amounts_positive');
        DB::statement("UPDATE expenses SET status = 'rejected' WHERE status = 'cancelled'");
        DB::statement("UPDATE expenses SET allocation_type = 'direct' WHERE allocation_type = 'none'");
        DB::statement("ALTER TABLE expenses ALTER COLUMN status SET DEFAULT 'draft', ALTER COLUMN allocation_type SET DEFAULT 'direct'");
        DB::statement("ALTER TABLE expenses
            ADD CONSTRAINT expenses_status_check CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'allocated')),
            ADD CONSTRAINT expenses_allocation_type_check CHECK (allocation_type IN ('direct', 'proportional_weight', 'proportional_value', 'proportional_quantity', 'proportional_volume', 'manual'))");
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropForeign(['purchase_id', 'workspace_id']);
            $table->dropForeign(['trip_id', 'workspace_id']);
            $table->foreign('trip_id')->references('id')->on('trips')->nullOnDelete();
            $table->unique(['workspace_id', 'code']);
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropConstrainedForeignId('cancelled_by');
            $table->dropColumn(['purchase_id', 'exchange_rate', 'rate_origin', 'is_estimated', 'allocation_issue', 'cancelled_at', 'cancel_reason']);
        });
    }
};
