<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Une reception annulee ne retient plus les lignes de son achat : on peut les retirer en le corrigeant.
 * Un achat recu, meme en partie, n'est pas modifiable ; seul un bon annule peut donc perdre sa ligne.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE purchase_reception_items ALTER COLUMN purchase_item_id DROP NOT NULL');
        $this->onDelete('purchase_reception_items', 'purchase_reception_items_purchase_item_id_workspace_id_foreign', 'SET NULL (purchase_item_id)');
        $this->onDelete('inventory_batches', 'inventory_batches_purchase_item_id_same_workspace', 'SET NULL (purchase_item_id)');
    }

    public function down(): void
    {
        $this->onDelete('inventory_batches', 'inventory_batches_purchase_item_id_same_workspace', 'RESTRICT');
        $this->onDelete('purchase_reception_items', 'purchase_reception_items_purchase_item_id_workspace_id_foreign', 'RESTRICT');
        DB::statement('ALTER TABLE purchase_reception_items ALTER COLUMN purchase_item_id SET NOT NULL');
    }

    private function onDelete(string $table, string $constraint, string $action): void
    {
        DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$constraint}");
        DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$constraint} FOREIGN KEY (purchase_item_id, workspace_id) REFERENCES purchase_items (id, workspace_id) ON DELETE {$action}");
    }
};
