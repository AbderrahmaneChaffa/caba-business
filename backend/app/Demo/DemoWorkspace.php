<?php

namespace App\Demo;

use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/** L'entreprise fictive complete, « Caba Store Oran ». Elle seule est remplie, comptee et remise a zero. */
final class DemoWorkspace
{
    public const NAME = 'Caba Store Oran — Démonstration';

    /** Reconnait l'espace, meme si une personne change son nom en l'essayant. */
    public const SLUG = 'caba-store-oran-demonstration';

    /** Jours d'activite racontes. */
    public const AGE = 335;

    /** Ce que la commande annonce, module par module. */
    private const MODULES = [
        'Voyages' => 'trips', 'Opérations de change' => 'currency_exchanges', 'Fournisseurs' => 'suppliers', 'Catégories' => 'product_categories', 'Produits' => 'products',
        'Variantes' => 'product_variants', 'Images de produits' => 'product_images', 'Achats' => 'purchases', 'Paiements aux fournisseurs' => 'purchase_payments', 'Arrivages' => 'purchase_receptions',
        'Dépenses' => 'expenses', 'Coûts de revient calculés' => 'landed_costs', 'Lieux de stockage' => 'warehouses', 'Mouvements de stock' => 'stock_movements', 'Ajustements de stock' => 'inventory_adjustments',
        'Transferts' => 'inventory_transfers', 'Clients' => 'customers', 'Ventes' => 'sales', 'Encaissements' => 'sale_payments', 'Retours' => 'sale_returns', 'Factures et avoirs' => 'invoices',
        'Annonces en ligne' => 'listings', 'Commandes en ligne' => 'market_orders', 'Réclamations' => 'market_cases',
    ];

    public static function find(): ?Workspace
    {
        return Workspace::where('slug', self::SLUG)->first();
    }

    public static function isFilled(Workspace $workspace): bool
    {
        return CurrentWorkspace::within($workspace, fn () => DB::table('trips')->where('workspace_id', $workspace->id)->exists());
    }

    /** @return array<string, int> */
    public static function counts(Workspace $workspace): array
    {
        return CurrentWorkspace::within($workspace, fn () => array_map(fn (string $table) => DB::table($table)->where('workspace_id', $workspace->id)->count(), self::MODULES));
    }
}
