<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Factures et avoirs. Une piece emise ne se modifie plus et ne s'efface pas : elle s'annule, et son numero
 * reste pris. La table n'avait jamais servi.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->requireEmpty('les reprendre avant cette migration');

        DB::statement('ALTER TABLE invoices DROP CONSTRAINT invoices_status_check');
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropForeign(['sale_id']);
            $table->dropUnique(['sale_id']);
            // Le PDF se refait a l'identique depuis « content »
            $table->dropColumn(['file_path', 'due_date']);

            $table->string('kind', 20)->default('invoice')->after('workspace_id');
            $table->uuid('sale_return_id')->nullable()->after('sale_id');
            $table->uuid('invoice_id')->nullable()->after('sale_return_id'); // facture que corrige un avoir
            $table->string('language', 2)->default('fr')->after('status');
            $table->decimal('total_amount', 18, 6);
            $table->jsonb('content'); // vendeur, client, lignes et totaux, tels qu'au jour de l'emission
            $table->timestamp('sent_at')->nullable();
            $table->string('sent_to')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->foreignUuid('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('cancel_reason')->nullable();

            $table->unique(['id', 'workspace_id']);
            $table->index('sale_id');
        });

        DB::unprepared(<<<'SQL'
            ALTER TABLE invoices ALTER COLUMN status SET DEFAULT 'issued', ALTER COLUMN series SET NOT NULL, ALTER COLUMN sequence SET NOT NULL, ALTER COLUMN issued_at SET NOT NULL;
            ALTER TABLE invoices
                ADD CONSTRAINT invoices_sale_id_same_workspace FOREIGN KEY (sale_id, workspace_id) REFERENCES sales (id, workspace_id) ON DELETE RESTRICT,
                ADD CONSTRAINT invoices_sale_return_id_same_workspace FOREIGN KEY (sale_return_id, workspace_id) REFERENCES sale_returns (id, workspace_id) ON DELETE RESTRICT,
                ADD CONSTRAINT invoices_invoice_id_same_workspace FOREIGN KEY (invoice_id, workspace_id) REFERENCES invoices (id, workspace_id) ON DELETE RESTRICT,
                ADD CONSTRAINT invoices_status_check CHECK (status IN ('issued', 'cancelled')),
                ADD CONSTRAINT invoices_valid CHECK (
                    sequence > 0 AND total_amount >= 0
                    AND ((kind = 'invoice' AND sale_return_id IS NULL AND invoice_id IS NULL)
                        OR (kind = 'credit_note' AND sale_return_id IS NOT NULL AND invoice_id IS NOT NULL)));

            -- Une vente n'a qu'une facture en vigueur, un retour qu'un avoir
            CREATE UNIQUE INDEX invoices_one_per_sale ON invoices (sale_id) WHERE kind = 'invoice' AND status = 'issued';
            CREATE UNIQUE INDEX invoices_one_per_return ON invoices (sale_return_id) WHERE status = 'issued';

            CREATE OR REPLACE FUNCTION refuse_invoice_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    RAISE EXCEPTION 'Une facture emise ne s''efface pas';
                END IF;
                IF (OLD.workspace_id, OLD.kind, OLD.number, OLD.series, OLD.sequence, OLD.invoice_date, OLD.sale_id, OLD.total_amount, OLD.content, OLD.language, OLD.issued_at)
                    IS DISTINCT FROM (NEW.workspace_id, NEW.kind, NEW.number, NEW.series, NEW.sequence, NEW.invoice_date, NEW.sale_id, NEW.total_amount, NEW.content, NEW.language, NEW.issued_at)
                    OR OLD.sale_return_id IS DISTINCT FROM NEW.sale_return_id OR OLD.invoice_id IS DISTINCT FROM NEW.invoice_id
                    OR (OLD.status = 'cancelled' AND NEW.status <> 'cancelled') THEN
                    RAISE EXCEPTION 'Une facture emise ne se modifie pas';
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER invoices_frozen BEFORE UPDATE OR DELETE ON invoices FOR EACH ROW EXECUTE FUNCTION refuse_invoice_change();
            CREATE TRIGGER invoices_no_truncate BEFORE TRUNCATE ON invoices FOR EACH STATEMENT EXECUTE FUNCTION refuse_log_change();
        SQL);
    }

    public function down(): void
    {
        // Un numero de facture deja donne ne se reprend pas : seule la restauration d'une sauvegarde le permet
        $this->requireEmpty('retour en arriere refuse, restaurer plutot la sauvegarde d\'avant la migration');

        DB::unprepared(<<<'SQL'
            DROP TRIGGER invoices_no_truncate ON invoices;
            DROP TRIGGER invoices_frozen ON invoices;
            DROP FUNCTION refuse_invoice_change();
            DROP INDEX invoices_one_per_sale;
            DROP INDEX invoices_one_per_return;
            ALTER TABLE invoices
                DROP CONSTRAINT invoices_valid, DROP CONSTRAINT invoices_status_check, DROP CONSTRAINT invoices_invoice_id_same_workspace,
                DROP CONSTRAINT invoices_sale_return_id_same_workspace, DROP CONSTRAINT invoices_sale_id_same_workspace;
            ALTER TABLE invoices ALTER COLUMN status SET DEFAULT 'draft', ALTER COLUMN series DROP NOT NULL, ALTER COLUMN sequence DROP NOT NULL, ALTER COLUMN issued_at DROP NOT NULL;
            ALTER TABLE invoices ADD CONSTRAINT invoices_status_check CHECK (status IN ('draft', 'issued', 'paid', 'partial', 'cancelled', 'refunded'));
        SQL);
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropIndex(['sale_id']);
            $table->dropUnique(['id', 'workspace_id']);
            $table->dropColumn(['kind', 'sale_return_id', 'invoice_id', 'language', 'total_amount', 'content', 'sent_at', 'sent_to', 'cancelled_at', 'cancelled_by', 'cancel_reason']);
            $table->date('due_date')->nullable();
            $table->string('file_path')->nullable();
            $table->unique('sale_id');
            $table->foreign('sale_id')->references('id')->on('sales')->onDelete('cascade');
        });
    }

    private function requireEmpty(string $advice): void
    {
        if (DB::table('invoices')->exists()) {
            throw new RuntimeException("La table invoices contient deja des lignes : {$advice}.");
        }
    }
};
