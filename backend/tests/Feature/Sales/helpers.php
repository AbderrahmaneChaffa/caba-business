<?php

use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/../Inventory/helpers.php';

/** Client cree par l'API. */
function customer(Company $company, string $name = 'Karim', array $data = []): string
{
    return $company->post('customers', ['name' => $name, ...$data])->assertCreated()->json('data.id');
}

/** Vente confirmee, a credit, de pieces a 150 dinars. Chaque ligne ne precise que ce qui la distingue. */
function sale(Company $company, array $data = [], string $as = 'owner')
{
    $data['items'] = array_map(fn (array $item) => ['unit_id' => unit('pcs'), 'quantity' => '1', 'unit_price' => '150', ...$item], $data['items']);

    return $company->post('sales', [
        'customer_id' => array_key_exists('customer_id', $data) ? $data['customer_id'] : customer($company),
        'sale_date' => '2026-12-23', 'status' => 'confirmed', ...$data,
    ], $as);
}

/** Paiement en especes. */
function cash(string $amount, array $data = []): array
{
    return ['payment_method_id' => DB::table('payment_methods')->whereNull('workspace_id')->where('name', 'Cash')->value('id'), 'amount' => $amount, ...$data];
}
