<?php

namespace App\Console\Commands;

use App\Models\Purchase;
use App\Models\Workspace;
use App\Services\ReceptionService;
use Illuminate\Console\Command;

/** A lancer une fois apres l'ajout du module Stock. Sans effet sur un achat qui a deja une reception. */
class ReceivePastPurchases extends Command
{
    protected $signature = 'stock:receive-past {--workspace= : un seul espace}';

    protected $description = 'Fait entrer en stock les achats recus avant que le stock existe';

    public function handle(ReceptionService $receptions): int
    {
        $count = 0;

        foreach (Workspace::when($this->option('workspace'), fn ($query, $id) => $query->whereKey($id))->pluck('id') as $workspaceId) {
            app()->instance('current_workspace_id', $workspaceId);

            Purchase::where('status', 'received')->whereDoesntHave('receptions')->orderBy('received_date')->orderBy('code')->get()
                ->each(function (Purchase $purchase) use ($receptions, &$count): void {
                    $receptions->receivePast($purchase);
                    $count++;
                });
        }
        app()->forgetInstance('current_workspace_id');
        $this->info("{$count} achat(s) entre(s) en stock.");

        return self::SUCCESS;
    }
}
