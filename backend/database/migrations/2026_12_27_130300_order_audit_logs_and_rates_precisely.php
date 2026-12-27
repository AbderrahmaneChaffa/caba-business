<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Deux evenements, ou deux taux, saisis dans la meme seconde doivent garder leur ordre.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE audit_logs ALTER COLUMN created_at TYPE timestamp(6)');
        DB::statement('ALTER TABLE exchange_rates ALTER COLUMN created_at TYPE timestamp(6)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE exchange_rates ALTER COLUMN created_at TYPE timestamp(0)');
        DB::statement('ALTER TABLE audit_logs ALTER COLUMN created_at TYPE timestamp(0)');
    }
};
