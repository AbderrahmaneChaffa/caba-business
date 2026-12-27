<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Clients, ventes en dinars, paiements, retours, et le lien entre chaque piece vendue et le lot dont elle sort.
 * Les tables de vente n'avaient jamais servi.
 */
return new class extends Migration
{
    private const TABLES = ['customers', 'sales', 'sale_items', 'sale_payments', 'invoices'];

    public function up(): void
    {
        $this->requireEmpty(self::TABLES, 'les reprendre avant cette migration');

        Schema::table('customers', function (Blueprint $table) {
            // Le solde se calcule depuis les ventes : une copie finirait par mentir
            $table->dropColumn('current_balance');
            $table->unique(['id', 'workspace_id']);
        });
        $this->reusableCode('customers');

        $this->sales();
        $this->items();
        $this->payments();
        $this->returns();
        $this->batches();
    }

    private function sales(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->uuid('warehouse_id')->nullable()->after('customer_id');
            $table->date('due_date')->nullable()->after('delivery_date');
            $table->decimal('exchange_rate', 18, 8)->default(1)->after('exchange_rate_id');
            // Ce qui compte dans la marge : remises deduites, sans taxe ni livraison
            $table->decimal('revenue', 18, 6)->default(0)->after('total_amount_dzd');
            // Part des retours : a rendre au client, retiree du chiffre d'affaires, remise en stock
            $table->decimal('returned_amount', 18, 6)->default(0)->after('balance_due_dzd');
            $table->decimal('returned_revenue', 18, 6)->default(0)->after('returned_amount');
            $table->decimal('returned_cost', 18, 6)->default(0)->after('returned_revenue');
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();
            $table->dropColumn('gross_margin_percentage'); // un rapport de deux colonnes voisines
            $table->unique(['id', 'workspace_id']);
        });
        $this->reusableCode('sales');
        $this->sameWorkspace('sales', ['customer_id' => 'customers', 'warehouse_id' => 'warehouses', 'trip_id' => 'trips']);
        $this->allow('sales', 'status', ['draft', 'confirmed', 'cancelled']);
        // Un solde negatif est permis : c'est ce que l'entreprise doit rendre apres un retour deja paye
        DB::statement(<<<'SQL'
            ALTER TABLE sales ADD CONSTRAINT sales_amounts CHECK (
                subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND shipping_cost >= 0 AND total_amount >= 0
                AND paid_amount >= 0 AND total_cogs >= 0 AND exchange_rate > 0
                AND returned_amount >= 0 AND returned_amount <= total_amount AND returned_revenue <= revenue AND returned_cost <= total_cogs)
            SQL);
    }

    private function items(): void
    {
        Schema::table('sale_items', function (Blueprint $table) {
            $table->foreignUuid('workspace_id')->after('id')->constrained()->cascadeOnDelete();
            $table->string('price_basis', 10)->default('unit')->after('unit_price');
            // Part de la remise globale, de la taxe et de la livraison ; line_total_dzd les comprend
            $table->decimal('charges_share', 18, 6)->default(0)->after('line_total');
            $table->decimal('revenue', 18, 6)->default(0)->after('line_total_dzd');
            $table->decimal('quantity_returned', 18, 6)->default(0)->after('quantity_base');
            $table->dropColumn(['gross_profit', 'gross_margin_percentage']);
            $table->unique(['id', 'workspace_id']);
            $table->index('product_id');
        });
        $this->sameWorkspace('sale_items', ['sale_id' => 'sales', 'product_id' => 'products'], ['sale_id' => 'CASCADE']);
        $this->variantOfProduct('sale_items');
        $this->allow('sale_items', 'price_basis', ['unit', 'base', 'total']);
        DB::statement(<<<'SQL'
            ALTER TABLE sale_items ADD CONSTRAINT sale_items_valid CHECK (
                quantity > 0 AND quantity_base > 0 AND unit_price >= 0 AND line_total >= 0
                AND quantity_returned >= 0 AND quantity_returned <= quantity_base)
            SQL);

        // De quels lots sortent les pieces d'une ligne, et a quel cout : fige a la confirmation
        Schema::create('sale_item_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('sale_item_id');
            $table->foreignUuid('batch_id')->constrained('inventory_batches')->restrictOnDelete();
            // Achat d'origine, meme apres un transfert ou un retour : c'est lui qui donne le profit d'un voyage
            $table->uuid('purchase_item_id')->nullable();
            $table->decimal('quantity', 18, 6);
            $table->decimal('quantity_returned', 18, 6)->default(0);
            $table->decimal('unit_cost', 18, 6);
            $table->decimal('total_cost', 18, 6);
            $table->unsignedSmallInteger('position');
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->unique(['sale_item_id', 'position']);
            $table->index('batch_id');
            $table->index('purchase_item_id');
        });
        $this->sameWorkspace('sale_item_batches', ['sale_item_id' => 'sale_items', 'purchase_item_id' => 'purchase_items'], ['sale_item_id' => 'CASCADE', 'purchase_item_id' => 'SET NULL (purchase_item_id)']);
        DB::statement('ALTER TABLE sale_item_batches ADD CONSTRAINT sale_item_batches_valid CHECK (quantity > 0 AND quantity_returned >= 0 AND quantity_returned <= quantity AND unit_cost >= 0 AND total_cost >= 0)');
    }

    private function payments(): void
    {
        Schema::table('sale_payments', function (Blueprint $table) {
            $table->foreignUuid('workspace_id')->after('id')->constrained()->cascadeOnDelete();
            $table->string('type', 10)->default('payment')->after('sale_id');
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();
            $table->unique(['id', 'workspace_id']);
            $table->index(['workspace_id', 'payment_date']);
        });
        $this->sameWorkspace('sale_payments', ['sale_id' => 'sales'], ['sale_id' => 'CASCADE']);
        $this->allow('sale_payments', 'type', ['payment', 'refund']);
        DB::statement('ALTER TABLE sale_payments ADD CONSTRAINT sale_payments_positive CHECK (amount > 0 AND amount_dzd > 0)');
    }

    private function returns(): void
    {
        Schema::create('sale_returns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('sale_id');
            $table->uuid('warehouse_id');
            $table->string('code', 50);
            $table->date('return_date');
            $table->string('reason', 30);
            $table->text('notes')->nullable();
            $table->decimal('amount', 18, 6);  // a rendre au client, taxe comprise
            $table->decimal('revenue', 18, 6); // retire du chiffre d'affaires
            $table->decimal('cost', 18, 6);    // remis en stock
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->unique(['workspace_id', 'code']);
            $table->index('sale_id');
            $table->index(['workspace_id', 'return_date']);
        });
        $this->sameWorkspace('sale_returns', ['sale_id' => 'sales', 'warehouse_id' => 'warehouses']);
        $this->allow('sale_returns', 'reason', ['defective', 'wrong_item', 'changed_mind', 'other']);

        Schema::create('sale_return_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('sale_return_id');
            $table->uuid('sale_item_id')->nullable(); // vide si la ligne a disparu apres l'annulation du retour
            $table->decimal('quantity', 18, 6); // en unites de base
            $table->boolean('restock');
            $table->decimal('amount', 18, 6);
            $table->decimal('revenue', 18, 6);
            $table->decimal('cost', 18, 6);
            $table->timestamps();

            $table->unique(['id', 'workspace_id']);
            $table->index('sale_return_id');
            $table->index('sale_item_id');
        });
        $this->sameWorkspace('sale_return_items', ['sale_return_id' => 'sale_returns', 'sale_item_id' => 'sale_items'], ['sale_return_id' => 'CASCADE', 'sale_item_id' => 'SET NULL (sale_item_id)']);
        DB::statement('ALTER TABLE sale_return_items ADD CONSTRAINT sale_return_items_valid CHECK (quantity > 0 AND amount >= 0 AND revenue >= 0 AND cost >= 0 AND (restock OR cost = 0))');

        // Quelles pieces reviennent, et dans quel lot elles ont ete remises (aucun si elles sont perdues)
        Schema::create('sale_return_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained()->cascadeOnDelete();
            $table->uuid('sale_return_item_id');
            $table->uuid('sale_item_batch_id');
            $table->foreignUuid('batch_id')->nullable()->constrained('inventory_batches')->restrictOnDelete();
            $table->decimal('quantity', 18, 6);
            $table->timestamps();

            $table->index('sale_return_item_id');
            $table->index('sale_item_batch_id');
        });
        $this->sameWorkspace('sale_return_batches', ['sale_return_item_id' => 'sale_return_items', 'sale_item_batch_id' => 'sale_item_batches'], ['sale_return_item_id' => 'CASCADE']);
        DB::statement('ALTER TABLE sale_return_batches ADD CONSTRAINT sale_return_batches_positive CHECK (quantity > 0)');
    }

    private function batches(): void
    {
        Schema::table('inventory_batches', function (Blueprint $table) {
            // Pieces rendues a un cout qui n'est plus celui de leur achat : elles gardent le leur, mais leur
            // achat d'origine reste connu. Vide partout ailleurs, ou purchase_item_id suffit.
            $table->uuid('origin_purchase_item_id')->nullable()->after('purchase_item_id');
        });
        $this->sameWorkspace('inventory_batches', ['origin_purchase_item_id' => 'purchase_items'], ['origin_purchase_item_id' => 'SET NULL (origin_purchase_item_id)']);
    }

    public function down(): void
    {
        // Effacerait les ventes et leurs couts : seule la restauration d'une sauvegarde le permet
        $this->requireEmpty([...self::TABLES, 'sale_item_batches', 'sale_returns'], 'retour en arriere refuse, restaurer plutot la sauvegarde d\'avant la migration');

        $this->dropSameWorkspace('inventory_batches', ['origin_purchase_item_id']);
        Schema::table('inventory_batches', fn (Blueprint $table) => $table->dropColumn('origin_purchase_item_id'));

        foreach (['sale_return_batches', 'sale_return_items', 'sale_returns', 'sale_item_batches'] as $table) {
            Schema::dropIfExists($table);
        }

        DB::statement('ALTER TABLE sale_payments DROP CONSTRAINT sale_payments_positive');
        $this->dropSameWorkspace('sale_payments', ['sale_id']);
        Schema::table('sale_payments', function (Blueprint $table) {
            $table->dropIndex(['workspace_id', 'payment_date']);
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['workspace_id', 'type', 'cancelled_at', 'cancelled_by', 'cancel_reason']);
        });

        DB::statement('ALTER TABLE sale_items DROP CONSTRAINT sale_items_valid');
        DB::statement('ALTER TABLE sale_items DROP CONSTRAINT sale_items_variant_of_product');
        $this->dropSameWorkspace('sale_items', ['sale_id', 'product_id']);
        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropIndex(['product_id']);
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['workspace_id', 'price_basis', 'charges_share', 'revenue', 'quantity_returned']);
            $table->decimal('gross_profit', 18, 6)->nullable();
            $table->decimal('gross_margin_percentage', 18, 6)->nullable();
        });

        DB::statement('ALTER TABLE sales DROP CONSTRAINT sales_amounts');
        $this->allow('sales', 'status', ['draft', 'confirmed', 'partial', 'delivered', 'cancelled', 'returned']);
        $this->dropSameWorkspace('sales', ['customer_id', 'warehouse_id', 'trip_id']);
        $this->usualCode('sales');
        Schema::table('sales', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['warehouse_id', 'due_date', 'exchange_rate', 'revenue', 'returned_amount', 'returned_revenue', 'returned_cost', 'cancelled_at', 'cancelled_by', 'cancel_reason']);
            $table->decimal('gross_margin_percentage', 18, 6)->default(0);
        });

        $this->usualCode('customers');
        Schema::table('customers', function (Blueprint $table) {
            $table->dropUnique(['id', 'workspace_id']);
            $table->decimal('current_balance', 18, 6)->default(0);
        });
    }

    /** @param  list<string>  $tables */
    private function requireEmpty(array $tables, string $advice): void
    {
        foreach ($tables as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException("La table {$table} contient deja des lignes : {$advice}.");
            }
        }
    }

    /** Le code d'une fiche supprimee redevient libre, comme pour les achats. */
    private function reusableCode(string $table): void
    {
        Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropUnique(['workspace_id', 'code']));
        DB::statement("CREATE UNIQUE INDEX {$table}_workspace_code_unique ON {$table} (workspace_id, code) WHERE deleted_at IS NULL");
    }

    private function usualCode(string $table): void
    {
        DB::statement("DROP INDEX {$table}_workspace_code_unique");
        Schema::table($table, fn (Blueprint $blueprint) => $blueprint->unique(['workspace_id', 'code']));
    }

    /**
     * @param  array<string, string>  $columns  colonne => table designee
     * @param  array<string, string>  $onDelete  RESTRICT par defaut
     */
    private function sameWorkspace(string $table, array $columns, array $onDelete = []): void
    {
        foreach ($columns as $column => $target) {
            $action = $onDelete[$column] ?? 'RESTRICT';
            DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_{$column}_same_workspace FOREIGN KEY ({$column}, workspace_id) REFERENCES {$target} (id, workspace_id) ON DELETE {$action}");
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
