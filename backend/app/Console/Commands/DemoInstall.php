<?php

namespace App\Console\Commands;

use App\Demo\DemoAccounts;
use App\Demo\DemoGuard;
use App\Demo\DemoPlatform;
use App\Demo\DemoReset;
use App\Demo\DemoWorkspace;
use App\Models\SystemSetting;
use App\Models\User;
use Database\Seeders\Demo\DemoSeeder;
use Illuminate\Console\Command;

class DemoInstall extends Command
{
    protected $signature = 'demo:install
        {--reset : Vide d\'abord l\'espace de demonstration, puis le remplit a nouveau}
        {--yes : Ne demande pas de confirmation}';

    protected $description = 'Installe l\'entreprise fictive Caba Store Oran, ou la remet a zero (jamais en production)';

    public function handle(DemoReset $reset, DemoPlatform $platform): int
    {
        if (!DemoGuard::allows()) {
            $this->error(DemoGuard::refusal());

            return self::FAILURE;
        }
        $workspace = DemoWorkspace::find();
        $buyer = User::where('email', DemoAccounts::BUYER[1])->first();

        if ($this->option('reset') && $workspace && $buyer) {
            if (!$this->option('yes') && !$this->confirm("Effacer toutes les donnees de l'espace « {$workspace->name} » ? Aucun autre espace n'est touche.")) {
                $this->line('Rien n\'a change.');

                return self::SUCCESS;
            }
            $this->info(number_format($reset->run($workspace, $buyer), 0, ',', ' ') . ' lignes effacees.');
        }

        $isNew = !$workspace || !DemoWorkspace::isFilled($workspace);
        if ($isNew) {
            $this->line('Onze mois d\'activite sont joues un par un : comptez une a trois minutes.');
        }
        $this->laravel->make(DemoSeeder::class)->setContainer($this->laravel)->setCommand($this)->__invoke();

        $workspace = DemoWorkspace::find();
        if (DemoGuard::isDemoSite()) {
            // Rien de reel sur ce site : le marche s'ouvre, et l'administration a d'autres entreprises a montrer
            SystemSetting::store(['market_open' => true]);
            $platform->run(User::where('email', DemoAccounts::SUPER_ADMIN[1])->sole(), $workspace);
        }
        $this->info($isNew ? "Espace « {$workspace->name} » installe." : "Espace « {$workspace->name} » deja installe : rien n'a change. « --reset » le remet a zero.");
        $counts = DemoWorkspace::counts($workspace);
        $this->table(['Module', 'Elements'], array_map(null, array_keys($counts), $counts));
        $this->line('Comptes et mots de passe : backend/storage/app/' . DemoAccounts::FILE);

        return self::SUCCESS;
    }
}
