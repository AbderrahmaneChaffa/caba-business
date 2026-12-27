<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Stock : receptions (partielles ou non), lots, mouvements, corrections et transferts.
 * Les tables de stock n'avaient jamais servi. Aucune ligne existante n'est modifiee : les achats deja
 * recus entrent en stock avec « php artisan stock:receive-past ».
 */
return new class extends Migration
{
    private const TABLES = ['inventory_batches', 'stock_movements', 'inventory_adjustments', 'inventory_transfers'];

    public function up(): void
    {
        $this->requireEmpty('les reprendre avant cette migration');

        Schema::table('warehouses', fn (Blueprint $table) => $table->unique(['id', 'workspace_id']));
        DB::statement('CREATE UNIQUE INDEX warehouses_one_default ON warehouses (workspace_id) WHERE is_default AND deleted_at IS NULL');

        Schema::table('product_variants', fn (Blueprint $table) => $table->unique(['id', 'product_id']));

        $this->receptions();
        $this->adjustmentsAndTransfers();
        $this->batches();
        $this->movements();
    }

    private function receptions(): void
    {
        Schema::create('purchase_receptions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('purchase_id');
            $table->uuid('warehouse_id');
            $table->string('code', 50);
            $table->date('received_date');
            $table->text('notes')->nullable();
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->unique(['workspace_id', 'code']);
            $table->index('purchase_id');
            $table->foreign(['purchase_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchases')->restrictOnDelete();
            $table->foreign(['warehouse_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('warehouses')->restrictOnDelete();
        });

        Schema::create('purchase_reception_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('purchase_reception_id');
            $table->uuid('purchase_item_id');
            // En unites de base. « missing » : commande, jamais arrive et qui n'arrivera plus.
            $table->decimal('quantity', 18, 6);
            $table->decimal('quantity_missing', 18, 6)->default(0);
            $table->timestamps();

            $table->unique(['purchase_reception_id', 'purchase_item_id']);
            $table->index('purchase_item_id');
            $table->foreign(['purchase_reception_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchase_receptions')->cascadeOnDelete();
            $table->foreign(['purchase_item_id', 'workspace_id'])->references(['id', 'workspace_id'])->on('purchase_items')->restrictOnDelete();
        });
        DB::statement('ALTER TABLE purchase_reception_items ADD CONSTRAINT purchase_reception_items_valid CHECK (quantity >= 0 AND quantity_missing >= 0 AND quantity + quantity_missing > 0)');

        Schema::table('purchase_items', function (Blueprint $table) {
            $table->decimal('quantity_received', 18, 6)->default(0)->after('quantity_base');
            $table->decimal('quantity_missing', 18, 6)->default(0)->after('quantity_received');
        });
        DB::statement('ALTER TABLE purchase_items ADD CONSTRAINT purchase_items_received CHECK (quantity_received >= 0 AND quantity_missing >= 0 AND quantity_received + quantity_missing <= quantity_base)');
    }

    private function adjustmentsAndTransfers(): void
    {
        Schema::table('inventory_adjustments', function (Blueprint $table) {
            $table->uuid('product_id')->after('warehouse_id');
            $table->uuid('variant_id')->nullable()->after('product_id');
            $table->decimal('quantity', 18, 6)->after('reason'); // signee : ce qui entre ou sort
            $table->decimal('counted_quantity', 18, 6)->nullable()->after('quantity');
            $table->decimal('total_cost', 18, 6)->after('counted_quantity');
            $table->unique(['id', 'workspace_id']);
            $table->index(['product_id', 'adjustment_date']);
        });
        $this->sameWorkspace('inventory_adjustments', ['warehouse_id' => 'warehouses', 'product_id' => 'products']);
        $this->variantOfProduct('inventory_adjustments');
        $this->allow('inventory_adjustments', 'reason', ['damaged', 'expired', 'lost', 'found', 'count_correction', 'theft', 'promotional', 'opening', 'other']);
        DB::statement('ALTER TABLE inventory_adjustments ADD CONSTRAINT inventory_adjustments_valid CHECK (quantity <> 0 AND sign(quantity) * sign(total_cost) >= 0 AND (type <> \'increase\' OR quantity > 0) AND (type <> \'decrease\' OR quantity < 0))');

        Schema::table('inventory_transfers', function (Blueprint $table) {
            $table->foreignUuid('cancelled_by')->nullable()->after('received_by')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('cancelled_by');
            $table->unique(['id', 'workspace_id']);
        });
        $this->sameWorkspace('inventory_transfers', ['from_warehouse_id' => 'warehouses', 'to_warehouse_id' => 'warehouses']);
        DB::statement('ALTER TABLE inventory_transfers ADD CONSTRAINT inventory_transfers_two_warehouses CHECK (from_warehouse_id <> to_warehouse_id)');
    }

    private function batches(): void
    {
        Schema::table('inventory_batches', function (Blueprint $table) {
            // Un lot vient d'une reception, d'une correction ou d'un transfert
            $table->uuid('reception_id')->nullable()->after('purchase_item_id');
            $table->uuid('adjustment_id')->nullable()->after('reception_id');
            $table->uuid('transfer_id')->nullable()->after('adjustment_id');
            // Cout propre au lot ; unit_cost est celui qui compte, identique au premier en FIFO, moyen en CUMP
            $table->decimal('landed_unit_cost', 18, 6)->after('unit_cost');
            // Unites du lot dont le cout pese encore sur le stock. En FIFO : celles qui restent. Au cout moyen,
            // chaque sortie emporte une part de tous les lots, pas seulement du plus ancien.
            $table->decimal('carried_quantity', 18, 6)->after('quantity_remaining');
            $table->index('purchase_item_id');
            $table->index('reception_id');
            $table->index('transfer_id');
            $table->foreign('reception_id')->references('id')->on('purchase_receptions')->restrictOnDelete();
            $table->foreign('adjustment_id')->references('id')->on('inventory_adjustments')->restrictOnDelete();
            $table->foreign('transfer_id')->references('id')->on('inventory_transfers')->restrictOnDelete();
        });
        // Departage les lots d'un meme jour dans l'ordre de leur arrivee
        DB::statement('ALTER TABLE inventory_batches ADD COLUMN sequence bigserial NOT NULL');
        $this->sameWorkspace('inventory_batches', ['warehouse_id' => 'warehouses', 'product_id' => 'products', 'purchase_item_id' => 'purchase_items']);
        $this->variantOfProduct('inventory_batches');
        $this->allow('inventory_batches', 'status', ['active', 'in_transit', 'depleted', 'cancelled', 'expired', 'damaged']);
        // Le stock negatif est impossible, quelle que soit l'ecriture qui le tenterait
        DB::statement('ALTER TABLE inventory_batches ADD CONSTRAINT inventory_batches_quantities CHECK (quantity_received > 0 AND quantity_remaining >= 0 AND quantity_remaining <= quantity_received AND carried_quantity >= 0 AND carried_quantity <= quantity_received AND unit_cost >= 0 AND landed_unit_cost >= 0)');
        DB::statement("CREATE INDEX inventory_batches_open ON inventory_batches (workspace_id, product_id, warehouse_id, received_date, sequence) WHERE quantity_remaining > 0");
    }

    private function movements(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->date('moved_on')->after('source_id');
            $table->uuid('created_by')->nullable()->change(); // cout recalcule en ligne de commande
        });
        DB::statement('ALTER TABLE stock_movements ADD COLUMN sequence bigserial NOT NULL');
        DB::statement('CREATE INDEX stock_movements_latest ON stock_movements (workspace_id, sequence)');
        $this->sameWorkspace('stock_movements', ['warehouse_id' => 'warehouses', 'product_id' => 'products']);
        $this->allow('stock_movements', 'type', ['in', 'out', 'transfer_in', 'transfer_out', 'adjustment', 'return', 'revaluation']);
        DB::statement(<<<'SQL'
            ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_valid CHECK (
                quantity_after = quantity_before + quantity AND quantity_before >= 0 AND quantity_after >= 0
                AND CASE type
                    WHEN 'in' THEN quantity > 0 WHEN 'transfer_in' THEN quantity > 0 WHEN 'return' THEN quantity > 0
                    WHEN 'out' THEN quantity < 0 WHEN 'transfer_out' THEN quantity < 0
                    WHEN 'adjustment' THEN quantity <> 0 ELSE quantity = 0 END)
            SQL);
        // Un mouvement ne se corrige pas : un autre le compense
        DB::unprepared(<<<'SQL'
            CREATE TRIGGER stock_movements_append_only BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION refuse_log_change();
            CREATE TRIGGER stock_movements_no_truncate BEFORE TRUNCATE ON stock_movements FOR EACH STATEMENT EXECUTE FUNCTION refuse_log_change();
        SQL);
    }

    public function down(): void
    {
        // Revenir en arriere effacerait le stock de quelqu'un : seule la restauration d'une sauvegarde le permet
        $this->requireEmpty('retour en arriere refuse, restaurer plutot la sauvegarde d\'avant la migration');
        DB::unprepared('DROP TRIGGER stock_movements_no_truncate ON stock_movements; DROP TRIGGER stock_movements_append_only ON stock_movements;');

        DB::statement('ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_valid');
        $this->allow('stock_movements', 'type', ['in', 'out', 'transfer_in', 'transfer_out', 'adjustment', 'return']);
        $this->dropSameWorkspace('stock_movements', ['warehouse_id', 'product_id']);
        DB::statement('DROP INDEX stock_movements_latest');
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->uuid('created_by')->nullable(false)->change();
            $table->dropColumn(['moved_on', 'sequence']);
        });

        DB::statement('DROP INDEX inventory_batches_open');
        DB::statement('ALTER TABLE inventory_batches DROP CONSTRAINT inventory_batches_quantities');
        $this->allow('inventory_batches', 'status', ['active', 'depleted', 'expired', 'damaged']);
        $this->dropSameWorkspace('inventory_batches', ['warehouse_id', 'product_id', 'purchase_item_id']);
        DB::statement('ALTER TABLE inventory_batches DROP CONSTRAINT inventory_batches_variant_of_product');
        Schema::table('inventory_batches', function (Blueprint $table) {
            $table->dropIndex(['purchase_item_id']);
            $table->dropColumn(['reception_id', 'adjustment_id', 'transfer_id', 'landed_unit_cost', 'carried_quantity', 'sequence']);
        });

        DB::statement('ALTER TABLE inventory_transfers DROP CONSTRAINT inventory_transfers_two_warehouses');
        $this->dropSameWorkspace('inventory_transfers', ['from_warehouse_id', 'to_warehouse_id']);
        Schema::table('inventory_transfers', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['cancelled_by', 'cancelled_at']);
        });
        DB::statement('ALTER TABLE inventory_adjustments DROP CONSTRAINT inventory_adjustments_valid');
        DB::statement('ALTER TABLE inventory_adjustments DROP CONSTRAINT inventory_adjustments_variant_of_product');
        $this->allow('inventory_adjustments', 'reason', ['damaged', 'expired', 'lost', 'found', 'count_correction', 'theft', 'promotional', 'other']);
        $this->dropSameWorkspace('inventory_adjustments', ['warehouse_id', 'product_id']);
        Schema::table('inventory_adjustments', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['product_id', 'variant_id', 'quantity', 'counted_quantity', 'total_cost']);
        });

        DB::statement('ALTER TABLE purchase_items DROP CONSTRAINT purchase_items_received');
        Schema::table('purchase_items', fn (Blueprint $table) => $table->dropColumn(['quantity_received', 'quantity_missing']));
        Schema::dropIfExists('purchase_reception_items');
        Schema::dropIfExists('purchase_receptions');
        Schema::table('product_variants', fn (Blueprint $table) => $table->dropUnique(['id', 'product_id']));
        DB::statement('DROP INDEX warehouses_one_default');
        Schema::table('warehouses', fn (Blueprint $table) => $table->dropUnique(['id', 'workspace_id']));
    }

    private function requireEmpty(string $advice): void
    {
        foreach (self::TABLES as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("La table {$table} contient deja des lignes : {$advice}.");
            }
        }
    }

    /** @param  array<string, string>  $columns  colonne => table designee */
    private function sameWorkspace(string $table, array $columns): void
    {
        foreach ($columns as $column => $target) {
            DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_{$column}_same_workspace FOREIGN KEY ({$column}, workspace_id) REFERENCES {$target} (id, workspace_id) ON DELETE RESTRICT");
        }
    }

    /** @param  list<string>  $columns */
    private function dropSameWorkspace(string $table, array $columns): void
    {
        foreach ($columns as $column) {
            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$table}_{$column}_same_workspace");
        }
    }

    private function variantOfProduct(string $table): void
    {
        DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_variant_of_product FOREIGN KEY (variant_id, product_id) REFERENCES product_variants (id, product_id) ON DELETE RESTRICT");
    }

    /** @param  list<string>  $values */
    private function allow(string $table, string $column, array $values): void
    {
        DB::statement("ALTER TABLE {$table} DROP CONSTRAINT IF EXISTS {$table}_{$column}_check");
        DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_{$column}_check CHECK ({$column} IN ('" . implode("', '", $values) . "'))");
    }
};
