<?php

namespace App\Console\Commands;

use App\Demo\DemoAccounts;
use App\Demo\DemoClient;
use App\Demo\DemoPlatform;
use App\Demo\DemoScenario;
use App\Demo\DemoStore;
use App\Services\DailyAlerts;
use Illuminate\Console\Command;

class DemoSetup extends Command
{
    protected $signature = 'demo:setup {--reset-passwords : Remplace les mots de passe des comptes de demonstration}';

    protected $description = 'Cree ou complete les comptes et les donnees de demonstration (local et test seulement)';

    public function handle(DemoAccounts $accounts, DemoPlatform $platform, DemoStore $store, DailyAlerts $alerts): int
    {
        // Liste fermee : un environnement inconnu est traite comme la production
        if (!$this->laravel->environment('local', 'testing')) {
            $this->error('Refuse : les comptes de demonstration n\'existent qu\'en local et en test.');

            return self::FAILURE;
        }

        DemoClient::forgetContext();
        [$workspace, $users, $superAdmin] = $accounts->prepare((bool) $this->option('reset-passwords'));
        // Un espace cree avant le module Stock a deja recu des achats, sans lot
        $this->callSilently('stock:receive-past', ['--workspace' => $workspace->id]);
        $api = new DemoClient($workspace, $users);
        $created = (new DemoScenario($workspace, $api))->run();
        $created += $platform->run($superAdmin, $workspace);
        $created += $store->run($workspace, $api, $superAdmin);
        // Retards et stock bas du scenario ; avant huit heures, la tache planifiee s'en chargera
        $alerts->run($workspace->refresh());

        $this->info("Espace « {$workspace->name} » : {$created} element(s) ajoute(s).");
        $this->table(['Compte', 'Adresse'], [DemoAccounts::SUPER_ADMIN, ...array_values(DemoAccounts::MEMBERS)]);
        $this->line('Mots de passe : backend/storage/app/' . DemoAccounts::FILE);

        $this->line('Code de double authentification de SuperAdmin Demo, sans telephone : php artisan demo:code');

        return self::SUCCESS;
    }
}
