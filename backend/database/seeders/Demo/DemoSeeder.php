<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoAccounts;
use App\Demo\DemoClient;
use App\Demo\DemoGuard;
use App\Demo\DemoWorkspace;
use App\Demo\DemoWorld;
use App\Services\DailyAlerts;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Onze mois d'activite d'une entreprise fictive. Chaque module inscrit ses operations au calendrier ; la vraie
 * API les joue ensuite dans l'ordre des dates. Un espace deja rempli reste tel quel.
 */
final class DemoSeeder extends Seeder
{
    private const MODULES = [
        StockSeeder::class, CatalogueSeeder::class, TripSeeder::class, PurchaseSeeder::class, ExpenseSeeder::class, SaleSeeder::class, StoreSeeder::class, OrderSeeder::class,
    ];

    public function run(DemoAccounts $accounts, DailyAlerts $alerts): void
    {
        DemoGuard::ensure();
        DemoClient::forgetContext();
        [$workspace, $members, $superAdmin, $buyer] = $accounts->prepareCompany();

        if (DemoWorkspace::isFilled($workspace)) {
            return;
        }
        $data = new DemoData;
        $world = new DemoWorld($workspace, $members, $superAdmin, $buyer);
        foreach (self::MODULES as $module) {
            app($module)->run($world, $data);
        }

        DB::transaction(function () use ($world, $workspace): void {
            $world->play();
            // Les notifications d'il y a plus de deux jours ont ete lues
            DB::table('notifications')->where('workspace_id', $workspace->id)->whereNull('read_at')->where('created_at', '<', now()->subDays(2))->update(['read_at' => now()->subDay()]);
        });
        // Clients en retard et stock bas du jour
        $alerts->run($workspace->refresh());
    }
}
