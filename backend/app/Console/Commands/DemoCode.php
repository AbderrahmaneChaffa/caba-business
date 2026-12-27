<?php

namespace App\Console\Commands;

use App\Demo\DemoAccounts;
use App\Models\User;
use App\Services\TwoFactor;
use Illuminate\Console\Command;

/** Remplace le telephone pour le compte SuperAdmin Demo. N'existe pour aucun autre compte. */
class DemoCode extends Command
{
    protected $signature = 'demo:code';

    protected $description = 'Affiche le code de double authentification actuel de SuperAdmin Demo (local et test seulement)';

    public function handle(TwoFactor $twoFactor): int
    {
        if (!$this->laravel->environment('local', 'testing')) {
            $this->error('Refuse : les comptes de demonstration n\'existent qu\'en local et en test.');

            return self::FAILURE;
        }

        $secret = User::where('email', DemoAccounts::SUPER_ADMIN[1])->value('two_factor_secret');
        if (!$secret) {
            $this->error('Connectez-vous d\'abord avec ce compte : l\'application vous propose d\'activer la double authentification.');

            return self::FAILURE;
        }
        $this->line($twoFactor->currentCode(decrypt($secret)));

        return self::SUCCESS;
    }
}
