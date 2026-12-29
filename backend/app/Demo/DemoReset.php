<?php

namespace App\Demo;

use App\Market\PublicImages;
use App\Models\User;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * Vide l'espace de demonstration, et lui seul. Les suppressions se font dans la portee de cet espace : la base
 * elle-meme refuse d'y montrer, donc d'y effacer, une ligne d'un autre espace.
 */
final class DemoReset
{
    /** Videes dans cet ordre : une table passe avant celles dont elle depend. */
    public const EMPTIED = [
        'activity_log', 'audit_logs', 'currency_exchanges', 'documents', 'exchange_rate_notebooks', 'expense_allocations', 'idempotency_keys', 'invoices', 'landed_costs',
        'listing_variants', 'market_case_messages', 'market_order_events', 'market_order_items', 'notifications', 'price_suggestions', 'product_images', 'product_packagings',
        'product_prices', 'profitability_snapshots', 'purchase_payments', 'purchase_reception_items', 'sale_payments', 'sale_return_batches', 'stock_movements', 'store_delivery_rates',
        'supplier_contacts', 'trip_budgets', 'unit_conversions', 'expenses', 'market_cases', 'sale_item_batches', 'sale_return_items', 'expense_categories', 'inventory_batches',
        'listings', 'market_orders', 'sale_items', 'sale_returns', 'inventory_adjustments', 'inventory_transfers', 'purchase_items', 'purchase_receptions', 'sales', 'stores',
        'customers', 'product_variants', 'purchases', 'warehouses', 'products', 'product_categories', 'suppliers', 'exchange_rates', 'trips', 'units',
    ];

    /** Gardees : l'espace, son equipe, ses reglages, son abonnement, et ce que l'administration a note. */
    public const KEPT = [
        'ai_prompts', 'ai_quotas', 'ai_usage_logs', 'currencies', 'model_has_roles', 'notification_preferences', 'payment_methods', 'payment_proofs', 'platform_logs', 'roles',
        'subscriptions', 'support_accesses', 'usage_tracking', 'users', 'voice_sessions', 'webhooks', 'workspace_invitations', 'workspace_members', 'workspace_settings',
    ];

    /** Ces journaux refusent toute suppression. Ils sont rouverts le temps de cette transaction, puis reproteges. */
    private const PROTECTED = ['audit_logs' => 'audit_logs_append_only', 'invoices' => 'invoices_frozen', 'stock_movements' => 'stock_movements_append_only'];

    public function __construct(private readonly PublicImages $images)
    {
    }

    /** @return int nombre de lignes effacees */
    public function run(Workspace $workspace, User $buyer): int
    {
        DemoGuard::ensure();
        if ($workspace->slug !== DemoWorkspace::SLUG) {
            throw new RuntimeException('Refuse : cet espace n\'est pas celui de demonstration.');
        }

        $files = ['images' => [], 'documents' => []];
        $deleted = DB::transaction(function () use ($workspace, $buyer, &$files): int {
            $this->protect(false);
            [$count, $checkouts] = CurrentWorkspace::within($workspace, function () use ($workspace, &$files): array {
                $files = $this->files($workspace);
                $checkouts = DB::table('market_orders')->where('workspace_id', $workspace->id)->pluck('checkout_id');
                $count = array_sum(array_map(fn (string $table) => DB::table($table)->where('workspace_id', $workspace->id)->delete(), self::EMPTIED));
                DB::table('workspace_settings')->where('workspace_id', $workspace->id)->update(['alert_state' => null]);

                return [$count, $checkouts];
            });
            // Un panier peut couvrir plusieurs boutiques : il reste tant qu'une autre y a sa commande
            CurrentWorkspace::everywhere(fn () => DB::table('market_checkouts')->whereIn('id', $checkouts->filter())
                ->whereNotExists(fn ($query) => $query->from('market_orders')->whereColumn('market_orders.checkout_id', 'market_checkouts.id'))->delete());
            DB::table('customer_addresses')->where('user_id', $buyer->id)->delete();
            $this->protect(true);

            return $count;
        });

        // Une fois l'effacement acquis : un retour en arriere laisserait des annonces sans image
        array_map($this->images->delete(...), $files['images']);
        Storage::disk('private')->delete($files['documents']);

        return $deleted;
    }

    private function protect(bool $isProtected): void
    {
        foreach (self::PROTECTED as $table => $trigger) {
            DB::statement("ALTER TABLE {$table} " . ($isProtected ? 'ENABLE' : 'DISABLE') . " TRIGGER {$trigger}");
        }
    }

    /** @return array{images: list<string|null>, documents: list<string>} */
    private function files(Workspace $workspace): array
    {
        $of = fn (string $table) => DB::table($table)->where('workspace_id', $workspace->id);

        return [
            'images' => [...$of('product_images')->pluck('file_path'), ...$of('stores')->pluck('logo'), ...$of('stores')->pluck('banner')],
            'documents' => $of('documents')->pluck('file_path')->all(),
        ];
    }
}
