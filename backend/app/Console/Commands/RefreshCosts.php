<?php

namespace App\Console\Commands;

use App\Models\Purchase;
use App\Models\Workspace;
use App\Services\CostUpdater;
use App\Support\CurrentWorkspace;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Reprend la repartition et le cout de revient de tous les achats. Sans effet quand tout est a jour ;
 * utile apres l'ajout du module, ou pour verifier que rien n'a diverge.
 */
class RefreshCosts extends Command
{
    protected $signature = 'costs:refresh';

    protected $description = 'Recalcule la repartition des depenses et les couts de revient de tous les espaces';

    public function handle(CostUpdater $costs): int
    {
        $before = DB::table('landed_costs')->count();

        foreach (Workspace::pluck('id') as $workspaceId) {
            app()->instance('current_workspace_id', $workspaceId);

            foreach (Purchase::orderBy('id')->get(['id', 'trip_id'])->groupBy(fn (Purchase $purchase) => $purchase->trip_id ?? $purchase->id) as $purchases) {
                DB::transaction(fn () => $costs->refresh([$purchases->first()->trip_id], $purchases->modelKeys()));
            }
        }
        CurrentWorkspace::leave();
        $this->info((DB::table('landed_costs')->count() - $before) . ' version(s) de cout ajoutee(s).');

        return self::SUCCESS;
    }
}
