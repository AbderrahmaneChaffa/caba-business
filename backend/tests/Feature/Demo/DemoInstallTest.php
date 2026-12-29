<?php

use App\Demo\DemoAccounts;
use App\Demo\DemoReset;
use App\Demo\DemoWorkspace;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    Storage::fake('local');
    Storage::fake('private');
    Storage::fake('media');
});

/** Toute ligne qui n'est pas a l'espace de demonstration, table par table : une seule modification change l'empreinte. */
function outsideDemo(string $demo): array
{
    // Vu de toute la plateforme : dans un espace, la base cacherait les lignes des autres
    return CurrentWorkspace::everywhere(fn () => collect([...DemoReset::EMPTIED, ...array_diff(DemoReset::KEPT, ['users'])])->mapWithKeys(fn (string $table) => [$table => DB::selectOne(
        "select count(*) || ' ' || coalesce(md5(string_agg(md5(t::text), '' order by md5(t::text))), '') as print from {$table} t where workspace_id is distinct from ?", [$demo],
    )->print])->all());
}

/** @return list<object> lignes qui contredisent une regle ; vide si tout concorde */
function incoherent(string $sql): array
{
    return DB::select($sql);
}

it('refuses to install or reset the demonstration outside its closed list of environments', function (string $environment) {
    app()->detectEnvironment(fn () => $environment);

    expect(Artisan::call('demo:install'))->toBe(1)
        ->and(Artisan::call('demo:install', ['--reset' => true, '--yes' => true]))->toBe(1)
        ->and(Artisan::output())->toContain('Refuse')
        ->and(DemoWorkspace::find())->toBeNull()
        ->and(User::where('email', 'like', '%@' . DemoAccounts::DOMAIN)->count())->toBe(0);
})->with(['production', 'staging', 'preproduction', 'inconnu']);

it('knows what to do with every table that carries a workspace', function () {
    $tables = collect(DB::select("select c.table_name as name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.column_name = 'workspace_id' and t.table_schema = 'public' and t.table_type = 'BASE TABLE'"))->pluck('name')->sort()->values()->all();

    expect(collect([...DemoReset::EMPTIED, ...DemoReset::KEPT])->sort()->values()->all())->toBe($tables);
});

it('installs a coherent company once, resets only that company, and leaves every other workspace untouched', function () {
    // Un espace reel, avec ses propres donnees
    $company = Company::create();
    $real = $company->workspace;
    foreach (['suppliers' => 'Fournisseur réel', 'products' => 'Produit réel', 'customers' => 'Client réel'] as $path => $name) {
        $company->call('POST', $path, ['name' => $name])->assertCreated();
    }
    $before = outsideDemo((string) Str::uuid());

    expect(Artisan::call('demo:install'))->toBe(0);
    $demo = DemoWorkspace::find();
    expect(outsideDemo($demo->id))->toBe($before)->and($demo->name)->toBe('Caba Store Oran — Démonstration');

    // Ce que la demande attend, module par module
    $counts = DemoWorkspace::counts($demo);
    expect($counts['Voyages'])->toBe(8)->and($counts['Fournisseurs'])->toBe(12)->and($counts['Produits'])->toBe(35)->and($counts['Catégories'])->toBe(6)
        ->and($counts['Clients'])->toBeGreaterThanOrEqual(60)->and($counts['Achats'])->toBe(23)->and($counts['Ventes'])->toBeGreaterThan(150)
        ->and($counts['Dépenses'])->toBeGreaterThan(60)->and($counts['Commandes en ligne'])->toBeGreaterThanOrEqual(25)->and($counts['Images de produits'])->toBe(35);
    $rows = fn (string $table) => DB::table($table)->where("{$table}.workspace_id", $demo->id);
    expect($rows('trips')->distinct()->pluck('destination_country')->sort()->values()->all())->toBe(['AE', 'CN', 'ES', 'FR', 'TR'])
        ->and($rows('purchases')->join('currencies', 'currencies.id', '=', 'currency_id')->distinct()->pluck('currencies.code')->sort()->values()->all())->toBe(['CNY', 'DZD', 'EUR', 'TRY', 'USD'])
        ->and($rows('sales')->distinct()->pluck('status')->sort()->values()->all())->toBe(['cancelled', 'confirmed', 'draft'])
        ->and($rows('sales')->where('status', 'confirmed')->where('paid_amount', '>', 0)->where('balance_due', '>', 0)->count())->toBeGreaterThan(2)
        ->and($rows('market_orders')->distinct()->pluck('status')->sort()->values()->all())->toBe(['cancelled', 'confirmed', 'delivered', 'pending', 'preparing', 'ready', 'refunded', 'refused', 'shipped']);

    // Les cinq roles, et un acheteur qui n'entre dans aucun espace
    foreach (DemoAccounts::MEMBERS as $role => [, $email]) {
        expect(User::where('email', $email)->sole()->workspaceMemberships()->where('workspace_id', $demo->id)->sole()->role->name)->toBe($role);
    }
    $buyer = User::where('email', DemoAccounts::BUYER[1])->sole();
    expect($buyer->account)->toBe('customer')->and($buyer->workspaceMemberships()->count())->toBe(0)
        ->and($rows('market_orders')->where('user_id', $buyer->id)->count())->toBeGreaterThan(2);

    $in = "workspace_id = '{$demo->id}'";
    // Stock : la somme des mouvements est ce qui reste dans les lots, hors marchandise en route entre deux depots
    expect(incoherent("select product_id from (select product_id, variant_id, warehouse_id, sum(quantity) q, 0 r from stock_movements where {$in} group by 1, 2, 3
            union all select product_id, variant_id, warehouse_id, 0, sum(quantity_remaining) from inventory_batches where {$in} and status <> 'in_transit' group by 1, 2, 3) t group by product_id, variant_id, warehouse_id having sum(q) <> sum(r)"))->toBe([])
        ->and($rows('inventory_batches')->where('quantity_remaining', '<', 0)->count())->toBe(0)
        // Ventes : total des lignes, paiements valables et reste a payer
        ->and(incoherent("select s.code from sales s where {$in} and total_amount <> (select sum(line_total) from sale_items where sale_id = s.id) - discount_amount + shipping_cost + tax_amount"))->toBe([])
        ->and(incoherent("select s.code from sales s where {$in} and paid_amount <> (select coalesce(sum(case type when 'refund' then -amount else amount end), 0) from sale_payments where sale_id = s.id and cancelled_at is null)"))->toBe([])
        ->and(incoherent("select s.code from sales s where {$in} and status = 'confirmed' and balance_due <> total_amount - returned_amount - paid_amount"))->toBe([])
        // Marge : revenu moins cout, jamais une vente a perte dans une entreprise qui va bien
        ->and(incoherent("select s.code from sales s where {$in} and status = 'confirmed' and total_cogs >= revenue"))->toBe([])
        // Achats recus : arrivages egaux aux quantites commandees
        ->and(incoherent("select i.id from purchase_items i join purchases p on p.id = i.purchase_id where p.{$in} and p.status = 'received' and i.quantity_base <> (select coalesce(sum(quantity), 0) from purchase_reception_items where purchase_item_id = i.id)"))->toBe([])
        // Commande en ligne acceptee : une vente du meme montant ; en attente ou refusee : aucune. Annulee : selon le moment
        ->and(incoherent("select o.number from market_orders o left join sales s on s.id = o.sale_id where o.{$in} and o.status <> 'cancelled' and (o.status in ('pending', 'refused')) = (o.sale_id is not null)"))->toBe([])
        ->and(incoherent("select o.number from market_orders o join sales s on s.id = o.sale_id where o.{$in} and s.total_amount <> o.total"))->toBe([])
        // Change : jamais plus de devises depensees qu'achetees, voyage par voyage
        ->and(incoherent("select t.code, c.code from trips t cross join currencies c where t.{$in} and c.workspace_id is null and c.code <> 'DZD' and
            (select coalesce(sum(received_amount), 0) from currency_exchanges where trip_id = t.id and received_currency_id = c.id)
            < (select coalesce(sum(p.paid_amount), 0) from purchases p where p.trip_id = t.id and p.currency_id = c.id) + (select coalesce(sum(amount), 0) from expenses where trip_id = t.id and currency_id = c.id)
            + (select coalesce(sum(paid_amount), 0) from currency_exchanges where trip_id = t.id and paid_currency_id = c.id)"))->toBe([])
        // Factures : les numeros suivent les dates
        ->and(incoherent("select number from (select number, invoice_date, lag(invoice_date) over (partition by kind order by series, sequence) previous from invoices where {$in}) t where invoice_date < previous"))->toBe([])
        // Aucun montant en virgule flottante
        ->and(incoherent("select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name !~ '^pg_' and data_type in ('real', 'double precision') and column_name ~ '(amount|price|cost|total|rate|quantity)'"))->toBe([]);

    // Une seconde installation ne change rien
    $installed = [DemoWorkspace::counts($demo), Storage::disk('local')->get(DemoAccounts::FILE)];
    expect(Artisan::call('demo:install'))->toBe(0)
        ->and([DemoWorkspace::counts($demo), Storage::disk('local')->get(DemoAccounts::FILE)])->toBe($installed)
        ->and(Workspace::where('slug', DemoWorkspace::SLUG)->count())->toBe(1)
        // Le marche de cette base reste comme l'administration l'a laisse
        ->and(SystemSetting::current()['market_open'])->toBeFalse();

    // Remise a zero : tout ce qu'une personne a ajoute disparait, rien d'autre
    expect(app(DemoReset::class)->run($demo, $buyer))->toBeGreaterThan(5000)
        ->and(array_sum(DemoWorkspace::counts($demo)))->toBe(0)
        ->and(outsideDemo($demo->id))->toBe($before)
        ->and(DB::table('market_checkouts')->count())->toBe(0)
        ->and(Storage::disk('media')->allFiles())->toBe([])
        ->and($demo->members()->count())->toBe(count(DemoAccounts::MEMBERS));

    // Les journaux sont de nouveau proteges
    expect(fn () => DB::transaction(fn () => DB::table('audit_logs')->where('workspace_id', $real->id)->delete()))->toThrow(Illuminate\Database\QueryException::class)
        // Aucun autre espace ne peut etre vide par erreur
        ->and(fn () => app(DemoReset::class)->run($real, $buyer))->toThrow(RuntimeException::class);
});
