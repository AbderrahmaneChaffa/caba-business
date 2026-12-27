<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Administration de la plateforme : role global, double authentification confirmee, journal de la
 * plateforme, annonces et acces de support. Les journaux ne se modifient plus, meme par l'application.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_super_admin')->default(false);
            $table->timestamp('two_factor_confirmed_at')->nullable();
        });

        Schema::create('platform_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('category', 20);
            $table->string('event', 60);
            $table->foreignUuid('user_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignUuid('workspace_id')->nullable()->constrained('workspaces')->restrictOnDelete();
            $table->string('target_type', 60)->nullable();
            $table->uuid('target_id')->nullable();
            $table->string('label')->nullable();
            $table->text('reason')->nullable();
            $table->json('details')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent')->nullable();
            $table->timestamp('created_at', 6);
            $table->index(['category', 'created_at']);
            $table->index(['event', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index(['target_type', 'target_id', 'created_at']);
        });
        DB::statement("ALTER TABLE platform_logs ADD CONSTRAINT platform_logs_category_check CHECK (category IN ('security', 'admin', 'system'))");

        Schema::create('announcements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('level', 10)->default('info');
            // Une valeur par langue ; le francais est obligatoire et sert de repli
            $table->json('title');
            $table->json('body');
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->index(['starts_at', 'ends_at']);
        });

        Schema::create('support_accesses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('workspace_id')->constrained('workspaces')->restrictOnDelete();
            $table->foreignUuid('requested_by')->constrained('users')->restrictOnDelete();
            $table->text('reason');
            $table->string('status', 10)->default('pending');
            $table->foreignUuid('decided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->index(['workspace_id', 'status']);
        });
        DB::statement("ALTER TABLE support_accesses ADD CONSTRAINT support_accesses_status_check CHECK (status IN ('pending', 'approved', 'refused', 'closed'))");
        DB::statement("CREATE UNIQUE INDEX support_accesses_one_open ON support_accesses (workspace_id) WHERE status IN ('pending', 'approved')");

        DB::unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION refuse_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'Le journal % est en ajout seul', TG_TABLE_NAME;
            END $$;
            CREATE TRIGGER platform_logs_append_only BEFORE UPDATE OR DELETE ON platform_logs FOR EACH ROW EXECUTE FUNCTION refuse_log_change();
            CREATE TRIGGER platform_logs_no_truncate BEFORE TRUNCATE ON platform_logs FOR EACH STATEMENT EXECUTE FUNCTION refuse_log_change();
            CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION refuse_log_change();
            CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION refuse_log_change();
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TRIGGER audit_logs_no_truncate ON audit_logs; DROP TRIGGER audit_logs_append_only ON audit_logs;');
        Schema::dropIfExists('support_accesses');
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('platform_logs');
        DB::unprepared('DROP FUNCTION refuse_log_change();');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['is_super_admin', 'two_factor_confirmed_at']));
    }
};
