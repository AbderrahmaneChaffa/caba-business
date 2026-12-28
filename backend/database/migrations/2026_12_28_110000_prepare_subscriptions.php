<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Paiement des abonnements. Une ligne de payment_proofs est une demande de paiement : l'offre choisie, le
 * montant calcule par le serveur, puis le justificatif du virement et la periode qu'il achete une fois
 * valide. La table n'avait jamais servi.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_proofs', function (Blueprint $table) {
            $table->foreignUuid('workspace_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $table->string('number', 20)->nullable()->after('workspace_id'); // a rappeler dans le libelle du virement
            $table->string('provider', 30)->default('bank_transfer')->after('payment_method_id');
            $table->foreignUuid('plan_id')->nullable()->after('subscription_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('from_plan_id')->nullable()->after('plan_id')->constrained('plans')->nullOnDelete();
            $table->string('billing_cycle', 10)->default('monthly')->after('from_plan_id');
            $table->decimal('price', 18, 6)->default(0)->after('billing_cycle');  // valeur de la periode achetee
            $table->decimal('credit', 18, 6)->default(0)->after('price');         // jours deja payes et non utilises
            $table->date('paid_on')->nullable()->after('reference');
            $table->decimal('received_amount', 18, 6)->nullable()->after('reviewed_at');
            $table->timestamp('period_starts_at')->nullable();
            $table->timestamp('period_ends_at')->nullable();
            // Periode reprise en deduction par un changement d'offre : elle ne compte plus
            $table->timestamp('credited_at')->nullable();
        });

        DB::unprepared(<<<'SQL'
            UPDATE payment_proofs SET workspace_id = subscriptions.workspace_id, plan_id = subscriptions.plan_id,
                billing_cycle = subscriptions.billing_cycle, price = payment_proofs.amount,
                number = 'CB-' || upper(substr(md5(payment_proofs.id::text), 1, 8))
            FROM subscriptions WHERE subscriptions.id = payment_proofs.subscription_id;

            ALTER TABLE payment_proofs
                ALTER COLUMN workspace_id SET NOT NULL, ALTER COLUMN number SET NOT NULL, ALTER COLUMN plan_id SET NOT NULL,
                ALTER COLUMN payment_method_id DROP NOT NULL,
                ALTER COLUMN file_path DROP NOT NULL, ALTER COLUMN file_name DROP NOT NULL,
                ALTER COLUMN mime_type DROP NOT NULL, ALTER COLUMN file_size DROP NOT NULL,
                DROP CONSTRAINT payment_proofs_status_check,
                ADD CONSTRAINT payment_proofs_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
                ADD CONSTRAINT payment_proofs_valid CHECK (
                    amount >= 0 AND price >= 0 AND credit >= 0 AND (received_amount IS NULL OR received_amount >= 0)
                    AND billing_cycle IN ('monthly', 'yearly')
                    AND (period_ends_at IS NULL OR period_ends_at > period_starts_at));

            CREATE UNIQUE INDEX payment_proofs_number_unique ON payment_proofs (number);
            CREATE INDEX payment_proofs_workspace_period_index ON payment_proofs (workspace_id, period_ends_at);
        SQL);

        Schema::table('subscriptions', function (Blueprint $table) {
            // Changement demande pour la fin de la periode payee
            $table->foreignUuid('next_plan_id')->nullable()->constrained('plans')->nullOnDelete();
            $table->string('next_billing_cycle', 10)->nullable();
            $table->index(['status', 'ends_at']);
        });
    }

    public function down(): void
    {
        if (DB::table('payment_proofs')->whereNull('file_path')->orWhere('status', 'cancelled')->exists()) {
            throw new RuntimeException('Des paiements sans justificatif existent : les reprendre avant de revenir en arriere.');
        }

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropIndex(['status', 'ends_at']);
            $table->dropConstrainedForeignId('next_plan_id');
            $table->dropColumn('next_billing_cycle');
        });

        DB::unprepared(<<<'SQL'
            ALTER TABLE payment_proofs
                DROP CONSTRAINT payment_proofs_valid,
                DROP CONSTRAINT payment_proofs_status_check,
                ADD CONSTRAINT payment_proofs_status_check CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[])),
                ALTER COLUMN file_path SET NOT NULL, ALTER COLUMN file_name SET NOT NULL,
                ALTER COLUMN mime_type SET NOT NULL, ALTER COLUMN file_size SET NOT NULL,
                ALTER COLUMN payment_method_id SET NOT NULL;
            DROP INDEX payment_proofs_number_unique;
            DROP INDEX payment_proofs_workspace_period_index;
        SQL);

        Schema::table('payment_proofs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('workspace_id');
            $table->dropConstrainedForeignId('plan_id');
            $table->dropConstrainedForeignId('from_plan_id');
            $table->dropColumn(['number', 'provider', 'billing_cycle', 'price', 'credit', 'paid_on', 'received_amount', 'period_starts_at', 'period_ends_at', 'credited_at']);
        });
    }
};
