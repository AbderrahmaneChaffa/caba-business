<?php

use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/../Catalog/helpers.php';

/** Achat a la piece, en dinars : la reception est faite par le test, ou par « stocked ». */
function ordered(Company $company, string $product, string $quantity, string $cost, array $data = []): string
{
    return purchase($company, [
        'currency_id' => currency('DZD'), 'exchange_rate' => null, 'order_date' => '2026-12-01',
        'items' => [['product_id' => $product, 'unit_id' => unit('pcs'), 'quantity' => $quantity, 'unit_price' => $cost, 'variant_id' => $data['variant_id'] ?? null]],
        ...array_diff_key($data, ['variant_id' => 1]),
    ])->assertCreated()->json('data.id');
}

function receive(Company $company, string $purchase, array $data = [], string $as = 'owner')
{
    return $company->post("purchases/{$purchase}/receptions", ['received_date' => '2026-12-21', ...$data], $as);
}

/** Lot en stock : « quantity » pieces a « cost » dinars, arrivees a cette date. */
function stocked(Company $company, string $product, string $quantity, string $cost, string $date = '2026-12-21', array $data = []): string
{
    $purchase = ordered($company, $product, $quantity, $cost, $data);
    receive($company, $purchase, ['received_date' => $date])->assertCreated();

    return $purchase;
}

function adjust(Company $company, string $product, array $data, string $as = 'owner')
{
    return $company->post('inventory/adjustments', ['product_id' => $product, 'type' => 'decrease', 'reason' => 'damaged', ...$data], $as);
}

function transfer(Company $company, string $product, string $from, string $to, string $quantity, array $data = [], string $as = 'owner')
{
    return $company->post('inventory/transfers', [
        'from_warehouse_id' => $from, 'to_warehouse_id' => $to, 'transfer_date' => '2026-12-22',
        'items' => [['product_id' => $product, 'quantity' => $quantity]], ...$data,
    ], $as);
}

function warehouse(Company $company, string $name = 'Depot 2', array $data = []): string
{
    return $company->post('warehouses', ['name' => $name, ...$data])->assertCreated()->json('data.id');
}

/** Quantite et valeur d'un produit, telles que l'API les donne. */
function level(Company $company, string $product, string $query = ''): array
{
    return $query
        ? collect($company->get("inventory/stock?{$query}")->assertOk()->json('data'))->firstWhere('product.id', $product)
        : $company->get("inventory/stock/{$product}")->assertOk()->json('data');
}

/** Lots encore en stock, dans l'ordre ou ils sortiront : « quantite a cout ». */
function lots(Company $company, string $product): array
{
    return collect($company->get("inventory/batches?product_id={$product}")->assertOk()->json('data'))
        ->map(fn (array $lot) => (float) $lot['quantity_remaining'] . ' a ' . (float) $lot['unit_cost_dzd'])->all();
}

/** Toujours vrai : le journal des mouvements et les lots disent la meme quantite, partout. */
function expectBalancedStock(): void
{
    $wrong = DB::select(<<<'SQL'
        select * from
            (select product_id, variant_id, warehouse_id, sum(quantity) as moved from stock_movements group by 1, 2, 3) m
            full join (select product_id, variant_id, warehouse_id, sum(quantity_remaining) as remaining from inventory_batches where status <> 'in_transit' group by 1, 2, 3) b
                on m.product_id = b.product_id and m.warehouse_id = b.warehouse_id and m.variant_id is not distinct from b.variant_id
        where coalesce(moved, 0) <> coalesce(remaining, 0)
        SQL);

    expect($wrong)->toBe([]);
}

/** Retire de la base de test une entreprise enregistree pour de bon, journaux compris. */
function forget(Company $company): void
{
    DB::statement('SET session_replication_role = replica');
    foreach (DB::select("select table_name from information_schema.columns where table_schema = 'public' and column_name = 'workspace_id' and table_name in (select tablename from pg_tables where schemaname = 'public')") as $table) {
        DB::table($table->table_name)->where('workspace_id', $company->workspace->id)->delete();
    }
    DB::table('workspaces')->where('id', $company->workspace->id)->delete();
    DB::table('users')->whereIn('id', array_map(fn ($user) => $user->id, $company->members))->delete();
}
