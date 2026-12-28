<?php

use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Services\Allocator;
use Brick\Math\BigDecimal;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    subscribe($this->company, 'pro'); // le carnet de change n'est pas dans l'offre gratuite
    $this->cash = DB::table('payment_methods')->whereNull('workspace_id')->where('type', 'cash')->value('id');
    $this->pay = fn (string $id, array $data = [], string $as = 'owner') => $this->company->post("purchases/{$id}/payments", [
        'payment_method_id' => $this->cash, 'currency_id' => currency('EUR'), 'amount' => '40', 'payment_date' => '2026-12-21', ...$data,
    ], $as);
    $this->trip = fn (array $data = []) => $this->company->post('trips', [
        'name' => 'Voyage', 'destination_country' => 'TR', 'currency_id' => currency('EUR'), ...$data,
    ])->assertCreated()->json('data.id');
});

test('10 cartons de 40 pieces a 10 EUR : 100 EUR, 25 000 DZD, 0,25 EUR et 62,50 DZD la piece', function (string $basis, string $price) {
    purchase($this->company, ['items' => [['price_basis' => $basis, 'unit_price' => $price]]])->assertCreated()
        ->assertJsonPath('data.code', 'PUR-0001')
        ->assertJsonPath('data.items.0.quantity_base', '400.000000')
        ->assertJsonPath('data.items.0.line_total', '100.000000')
        ->assertJsonPath('data.items.0.cost_per_base_unit', '0.250000')
        ->assertJsonPath('data.items.0.cost_per_base_unit_dzd', '62.500000')
        ->assertJsonPath('data.total_amount', '100.000000')
        ->assertJsonPath('data.total_amount_dzd', '25000.000000')
        ->assertJsonPath('data.balance_due', '100.000000')
        ->assertJsonPath('data.payment_status', 'unpaid');
})->with(['prix du carton' => ['unit', '10'], 'prix de la piece' => ['base', '0.25'], 'prix de la ligne' => ['total', '100']]);

test('la remise n est deduite qu une fois, par ligne puis sur le total', function () {
    purchase($this->company, [
        'items' => [['discount_percentage' => '10'], ['unit_price' => '5', 'discount_amount' => '2.5']],
        'discount_amount' => '7.5', 'shipping_cost' => '12', 'tax_amount' => '3', 'other_charges' => '0.5',
    ])->assertCreated()
        ->assertJsonPath('data.items.0.discount_amount', '10.000000')
        ->assertJsonPath('data.items.0.line_total', '90.000000')
        ->assertJsonPath('data.items.1.line_total', '47.500000')
        ->assertJsonPath('data.subtotal', '137.500000')
        ->assertJsonPath('data.total_amount', '145.500000') // 137,5 - 7,5 + 12 + 3 + 0,5
        ->assertJsonPath('data.total_amount_dzd', '36375.000000');
});

test('le total est la somme exacte des lignes, meme quand rien ne tombe juste', function () {
    $data = purchase($this->company, [
        'items' => [['unit_price' => '1', 'quantity' => '1'], ['unit_price' => '1', 'quantity' => '1'], ['unit_price' => '1', 'quantity' => '1']],
        'discount_amount' => '1', 'exchange_rate' => '247.33333333',
    ])->assertCreated()->json('data');

    expect(array_column($data['items'], 'charges_share'))->toBe(['-0.333334', '-0.333333', '-0.333333'])
        ->and(sumOf($data['items'], 'line_total', 'charges_share'))->toBe($data['total_amount'])->toBe('2.000000')
        ->and(sumOf($data['items'], 'line_total_dzd'))->toBe($data['total_amount_dzd'])->toBe('494.666667');
});

test('un partage rend toujours le montant exact, sans part negative, et de la meme facon', function () {
    mt_srand(20261227);

    for ($i = 0; $i < 500; $i++) {
        $amount = BigDecimal::ofUnscaledValue(mt_rand(1, 10 ** 12), 6);
        $weights = array_map(fn () => (string) BigDecimal::ofUnscaledValue(mt_rand(0, 10 ** 9), mt_rand(0, 6)), range(1, mt_rand(1, 40)));
        $weights[] = '0.000001';
        $parts = Allocator::split($amount, $weights);

        expect((string) array_reduce($parts, fn ($sum, $part) => $sum->plus($part), BigDecimal::zero()))->toBe((string) $amount)
            ->and(array_filter($parts, fn (BigDecimal $part) => $part->isNegative()))->toBe([])
            ->and(array_map(strval(...), Allocator::split($amount, $weights)))->toBe(array_map(strval(...), $parts));
    }
    expect(fn () => Allocator::split(BigDecimal::one(), ['0', '0']))->toThrow(InvalidArgumentException::class);
});

test('des echantillons gratuits partagent les frais selon les quantites', function () {
    purchase($this->company, ['items' => [['unit_price' => '0', 'quantity' => '1'], ['unit_price' => '0', 'quantity' => '3']], 'shipping_cost' => '8'])
        ->assertCreated()
        ->assertJsonPath('data.items.0.charges_share', '2.000000')
        ->assertJsonPath('data.items.1.charges_share', '6.000000')
        ->assertJsonPath('data.total_amount_dzd', '2000.000000');
});

test('modifier, ajouter ou supprimer un taux ne change aucun achat passe', function () {
    $rate = $this->company->post('exchange-rates', [
        'currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '250', 'rate_date' => '2026-12-01',
    ])->assertCreated()->json('data.id');
    $id = purchase($this->company, ['exchange_rate' => null])->assertCreated()
        ->assertJsonPath('data.exchange_rate', '250.00000000')->assertJsonPath('data.rate_origin', 'workspace')->json('data.id');
    $frozen = fn () => $this->company->get("purchases/{$id}")->assertOk()
        ->assertJsonPath('data.exchange_rate', '250.00000000')->assertJsonPath('data.total_amount_dzd', '25000.000000');

    $this->company->post('exchange-rates', [
        'currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '300', 'rate_date' => '2026-12-19',
    ])->assertCreated();
    $frozen();
    // Le taux d'un achat reste consultable. S'il disparaissait malgre tout, l'achat garderait le sien.
    $this->company->delete("exchange-rates/{$rate}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    DB::table('exchange_rates')->where('id', $rate)->delete();
    $frozen();

    // Corriger une quantite ne va pas chercher un autre taux
    $this->company->put("purchases/{$id}", ['shipping_cost' => '10'])->assertOk()
        ->assertJsonPath('data.exchange_rate', '250.00000000')->assertJsonPath('data.total_amount_dzd', '27500.000000');
});

test('l argent change pour le voyage fixe le taux de ses achats', function () {
    $trip = ($this->trip)();
    foreach ([['25000', '100'], ['52000', '200']] as [$paid, $received]) {
        $this->company->post('currency-exchanges', [
            'trip_id' => $trip, 'exchange_date' => '2026-12-10', 'paid_amount' => $paid, 'received_currency_id' => currency('EUR'), 'received_amount' => $received,
        ])->assertCreated();
    }

    purchase($this->company, ['trip_id' => $trip, 'exchange_rate' => null])->assertCreated()
        ->assertJsonPath('data.rate_origin', 'trip_exchanges')
        ->assertJsonPath('data.exchange_rate', '256.66666667')
        ->assertJsonPath('data.total_amount_dzd', '25666.666667');
    purchase($this->company, ['trip_id' => $trip, 'exchange_rate' => '260'])->assertCreated()->assertJsonPath('data.rate_origin', 'manual');
});

test('sans taux connu, l achat est refuse et rien n est enregistre', function () {
    purchase($this->company, ['exchange_rate' => null])->assertStatus(422)->assertJsonPath('error.code', 'RATE_MISSING');
    expect(DB::table('purchases')->count())->toBe(0);
    purchase($this->company, ['exchange_rate' => null, 'currency_id' => currency('DZD')])->assertCreated()
        ->assertJsonPath('data.exchange_rate', '1.00000000')->assertJsonPath('data.rate_origin', 'base')->assertJsonPath('data.total_amount_dzd', '100.000000');
});

test('changer le conditionnement d un produit ne change pas les pieces deja achetees', function () {
    $product = boxedProduct($this->company);
    $data = purchase($this->company, ['items' => [['product_id' => $product]]])->assertCreated()->json('data');
    $this->company->put("products/{$product}", ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '50']]])->assertOk();

    $item = array_intersect_key($data['items'][0], array_flip(['id', 'product_id', 'unit_id', 'quantity', 'unit_price']));
    $this->company->put("purchases/{$data['id']}", ['items' => [[...$item, 'unit_price' => '12']]])->assertOk()
        ->assertJsonPath('data.items.0.quantity_base', '400.000000')->assertJsonPath('data.total_amount', '120.000000');
    // Une quantite corrigee suit en revanche le conditionnement actuel
    $this->company->put("purchases/{$data['id']}", ['items' => [[...$item, 'quantity' => '9']]])->assertOk()
        ->assertJsonPath('data.items.0.id', $item['id'])->assertJsonPath('data.items.0.quantity_base', '450.000000');
});

test('une ligne impossible est refusee avec le champ concerne', function (array $item, string $field) {
    purchase($this->company, ['items' => [[], $item]])->assertStatus(422)->assertJsonValidationErrors($field);
    expect(DB::table('purchases')->count())->toBe(0);
})->with([
    'conditionnement inconnu' => [fn () => ['unit_id' => unit('box')], 'items.1.quantity'],
    'fraction de piece' => [['quantity' => '0.33'], 'items.1.quantity'],
    'remise superieure au prix' => [['discount_amount' => '101'], 'items.1.discount_amount'],
    'deux remises' => [['discount_amount' => '1', 'discount_percentage' => '1'], 'items.1.discount_amount'],
    'prix negatif' => [['unit_price' => '-1'], 'items.1.unit_price'],
    'quantite nulle' => [['quantity' => '0'], 'items.1.quantity'],
]);

test('paiements partiels, dans deux devises, jusqu au solde', function () {
    $id = purchase($this->company)->json('data.id');

    ($this->pay)($id, ['exchange_rate' => '252'])->assertCreated()
        ->assertJsonPath('data.payment_status', 'partial')->assertJsonPath('data.balance_due', '60.000000')
        ->assertJsonPath('data.paid_amount_dzd', '10080.000000')->assertJsonPath('data.exchange_gap_dzd', '80.000000');
    ($this->pay)($id, ['amount' => '60.000001', 'exchange_rate' => '250'])->assertStatus(422)->assertJsonValidationErrors('amount');

    // 70 USD acceptes par le fournisseur pour 60 EUR
    $dollars = ['currency_id' => currency('USD'), 'amount' => '70', 'exchange_rate' => '215'];
    ($this->pay)($id, $dollars)->assertStatus(422)->assertJsonValidationErrors('settled_amount');
    $data = ($this->pay)($id, [...$dollars, 'settled_amount' => '60'])->assertCreated()
        ->assertJsonPath('data.payment_status', 'paid')->assertJsonPath('data.balance_due_dzd', '0.000000')
        ->assertJsonPath('data.paid_amount_dzd', '25130.000000')->json('data');

    // Une annulation rouvre le reste a payer et garde la trace
    $url = "purchases/{$id}/payments/{$data['payments'][1]['id']}/cancel";
    $this->company->post($url, [])->assertStatus(422);
    $this->company->post($url, ['reason' => 'Billet refuse'])->assertOk()
        ->assertJsonPath('data.balance_due', '60.000000')->assertJsonPath('data.payments.1.cancel_reason', 'Billet refuse');
    $this->company->post($url, ['reason' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
});

test('un achat deja paye garde sa coherence', function () {
    $data = purchase($this->company)->json('data');
    ($this->pay)($data['id'], ['amount' => '90', 'exchange_rate' => '250'])->assertCreated();
    $change = fn (array $changes) => $this->company->put("purchases/{$data['id']}", $changes);

    $change(['discount_amount' => '10.01'])->assertStatus(422)->assertJsonValidationErrors('items');
    $change(['currency_id' => currency('USD'), 'exchange_rate' => '215'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_PAYMENTS');
    $change(['discount_amount' => '10'])->assertOk()->assertJsonPath('data.payment_status', 'paid');
    $this->company->put("purchases/{$data['id']}/status", ['status' => 'cancelled', 'reason' => 'x'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_PAYMENTS');
});

test('un achat suit ses statuts et se verrouille a la reception', function () {
    $id = purchase($this->company, ['status' => 'draft'])->assertCreated()->json('data.id');
    $to = fn (string $status, array $extra = []) => $this->company->put("purchases/{$id}/status", ['status' => $status, ...$extra]);

    ($this->pay)($id)->assertStatus(409)->assertJsonPath('error.code', 'PURCHASE_NOT_ORDERED');
    $to('partial')->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');
    $to('ordered')->assertOk();
    $this->company->delete("purchases/{$id}")->assertStatus(409);
    $to('received')->assertStatus(422)->assertJsonValidationErrors('received_date');
    $to('received', ['received_date' => '2026-12-22'])->assertOk()->assertJsonPath('data.received_date', '2026-12-22')->assertJsonPath('data.is_editable', false);

    $this->company->put("purchases/{$id}", ['discount_amount' => '1'])->assertStatus(409)->assertJsonPath('error.code', 'PURCHASE_LOCKED');
    $this->company->put("purchases/{$id}", ['notes' => 'Carton abime', 'supplier_invoice_number' => 'F-12'])->assertOk()->assertJsonPath('data.notes', 'Carton abime');

    $to('ordered')->assertOk()->assertJsonPath('data.received_date', null);
    $to('cancelled')->assertStatus(422)->assertJsonValidationErrors('reason');
    $to('cancelled', ['reason' => 'Rupture'])->assertOk()->assertJsonPath('data.cancel_reason', 'Rupture');
    $to('draft')->assertOk()->assertJsonPath('data.cancelled_at', null);
    $this->company->delete("purchases/{$id}")->assertNoContent();
    $this->company->get("purchases/{$id}")->assertNotFound();
});

test('un voyage annule refuse un achat ; un voyage ou un fournisseur utilise ne se supprime pas', function () {
    $trip = ($this->trip)(['budget_amount' => '100000']);
    $supplier = supplier($this->company);
    purchase($this->company, ['trip_id' => $trip, 'supplier_id' => $supplier])->assertCreated();
    purchase($this->company, ['trip_id' => $trip, 'status' => 'draft'])->assertCreated();

    $this->company->delete("trips/{$trip}")->assertStatus(409);
    $this->company->delete("suppliers/{$supplier}")->assertStatus(409);
    // Le brouillon ne compte pas dans le bilan
    $this->company->get("trips/{$trip}/summary")->assertOk()->assertExactJson(['data' => [
        'budget_dzd' => '100000.000000',
        'purchases' => ['count' => 1, 'total_dzd' => '25000.000000', 'balance_due_dzd' => '25000.000000'],
        'expenses' => ['count' => 0, 'total_dzd' => '0', 'pending_dzd' => '0', 'unallocated_dzd' => '0', 'by_category' => []],
        'spent_dzd' => '25000.000000', 'remaining_dzd' => '75000.000000', 'used_percent' => '25.00',
    ]]);

    $this->company->put("trips/{$trip}/status", ['status' => 'cancelled'])->assertOk();
    purchase($this->company, ['trip_id' => $trip])->assertStatus(409)->assertJsonPath('error.code', 'TRIP_CANCELLED');
});

test('liste filtree, totaux, historique du fournisseur et des prix du produit', function () {
    $product = boxedProduct($this->company);
    $supplier = supplier($this->company, 'Yiwu Trading');
    purchase($this->company, ['supplier_id' => $supplier, 'order_date' => '2026-12-01', 'items' => [['product_id' => $product]]]);
    $id = purchase($this->company, ['supplier_id' => $supplier, 'order_date' => '2026-12-15', 'items' => [['product_id' => $product, 'unit_price' => '12']], 'supplier_invoice_number' => 'INV-77'])->json('data.id');
    purchase($this->company, ['status' => 'draft', 'items' => [['product_id' => $product, 'unit_price' => '99']]]);
    ($this->pay)($id, ['amount' => '120', 'exchange_rate' => '250'])->assertCreated();

    $this->company->get("purchases?supplier_id={$supplier}")->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonPath('totals', ['count' => 2, 'total_amount_dzd' => '55000.000000', 'balance_due_dzd' => '25000.000000']);
    foreach (['payment_status=paid' => 1, 'payment_status=unpaid' => 2, 'status=draft' => 1, 'status=late' => 0, 'search=inv-77' => 1, 'search=yiwu' => 2, 'from=2026-12-10&to=2026-12-16' => 1] as $query => $count) {
        $this->company->get("purchases?{$query}")->assertOk()->assertJsonCount($count, 'data');
    }

    // Du plus recent au plus ancien ; un brouillon n'est pas un prix obtenu
    $this->company->get("products/{$product}/purchases")->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.cost_per_base_unit', '0.300000')->assertJsonPath('data.1.cost_per_base_unit', '0.250000')
        ->assertJsonPath("purchases.{$id}.supplier.name", 'Yiwu Trading');
});

test('chaque role ne fait que ce que ses permissions autorisent', function (string $role, array $allowed) {
    $id = purchase($this->company)->json('data.id');
    $draft = purchase($this->company, ['status' => 'draft'])->json('data.id');
    $supplier = supplier($this->company);
    $status = fn (bool $can, int $success) => $can ? $success : 403;

    $this->company->get('purchases', $role)->assertStatus($status($allowed['view'], 200));
    purchase($this->company, ['supplier_id' => $supplier], $role)->assertStatus($status($allowed['create'], 201));
    $this->company->put("purchases/{$id}", ['notes' => 'x'], $role)->assertStatus($status($allowed['create'], 200));
    ($this->pay)($id, ['exchange_rate' => '250'], $role)->assertStatus($status($allowed['pay'], 201));
    $this->company->put("purchases/{$id}/status", ['status' => 'received', 'received_date' => '2026-12-21'], $role)->assertStatus($status($allowed['receive'], 200));
    $this->company->delete("purchases/{$draft}", $role)->assertStatus($status($allowed['delete'], 204));
})->with([
    'admin' => ['admin', ['view' => true, 'create' => true, 'pay' => true, 'receive' => true, 'delete' => true]],
    'manager' => ['manager', ['view' => true, 'create' => true, 'pay' => true, 'receive' => true, 'delete' => false]],
    'staff' => ['staff', ['view' => true, 'create' => true, 'pay' => false, 'receive' => true, 'delete' => false]],
    'accountant' => ['accountant', ['view' => true, 'create' => false, 'pay' => true, 'receive' => false, 'delete' => false]],
]);

test('rien ne passe d une entreprise a une autre', function () {
    $other = Company::create();
    $foreign = [
        'supplier_id' => supplier($other),
        'trip_id' => $other->post('trips', ['name' => 'V', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->json('data.id'),
    ];
    $theirs = purchase($other)->json('data');
    $mine = purchase($this->company)->json('data');

    foreach (['', '/documents'] as $path) {
        $this->company->get("purchases/{$theirs['id']}{$path}")->assertNotFound();
    }
    $this->company->put("purchases/{$theirs['id']}", ['notes' => 'x'])->assertNotFound();
    $this->company->put("purchases/{$theirs['id']}/status", ['status' => 'cancelled', 'reason' => 'x'])->assertNotFound();
    ($this->pay)($theirs['id'], ['exchange_rate' => '250'])->assertNotFound();
    $this->company->get("products/{$theirs['items'][0]['product_id']}/purchases")->assertNotFound();

    foreach ($foreign as $field => $id) {
        purchase($this->company, [$field => $id])->assertStatus(422)->assertJsonValidationErrors($field);
        $this->company->put("purchases/{$mine['id']}", [$field => $id])->assertStatus(422);
        $this->company->get("purchases?{$field}={$id}")->assertStatus(422);
    }
    purchase($this->company, ['items' => [['product_id' => $theirs['items'][0]['product_id']]]])->assertStatus(422)->assertJsonValidationErrors('items.0.product_id');
    // L'identifiant d'une ligne d'un autre achat ne permet pas de la modifier
    $this->company->put("purchases/{$mine['id']}", ['items' => [[
        'id' => $theirs['items'][0]['id'], 'product_id' => $mine['items'][0]['product_id'], 'unit_id' => unit('ctn'), 'quantity' => '1', 'unit_price' => '1',
    ]]])->assertStatus(422);

    $method = $other->post('payment-methods', ['name' => 'Alipay', 'type' => 'mobile'])->assertCreated()->json('data.id');
    ($this->pay)($mine['id'], ['payment_method_id' => $method])->assertStatus(422)->assertJsonValidationErrors('payment_method_id');
    expect($this->company->get('payment-methods')->json('data.*.name'))->not->toContain('Alipay');
});

test('la variante doit appartenir au produit de la ligne', function () {
    $variants = fn (string $name) => ['variants' => [['name' => $name]]];
    $watch = boxedProduct($this->company, $variants('Noir'));
    $other = boxedProduct($this->company, $variants('Rouge'));
    $variant = fn (string $product) => $this->company->get("products/{$product}")->json('data.variants.0.id');

    purchase($this->company, ['items' => [['product_id' => $watch, 'variant_id' => $variant($watch)]]])->assertCreated()->assertJsonPath('data.items.0.variant.name', 'Noir');
    purchase($this->company, ['items' => [['product_id' => $watch, 'variant_id' => $variant($other)]]])->assertStatus(422)->assertJsonValidationErrors('items.0.variant_id');
});

test('PostgreSQL refuse un total faux, un paye superieur au total et une ligne d une autre entreprise', function (Closure $write) {
    purchase($this->company)->assertCreated();
    $theirs = purchase(Company::create())->json('data');

    // Vue de toutes les entreprises : les contraintes doivent suffire, sans le filtre par espace de la base
    app()->forgetInstance('current_workspace_id');
    expect(fn () => $write($theirs))->toThrow(QueryException::class);
})->with([
    'total' => [fn () => DB::table('purchases')->update(['total_amount' => 1])],
    'reste' => [fn () => DB::table('purchases')->update(['paid_amount' => 101, 'balance_due' => -1])],
    'espace' => [fn (array $theirs) => DB::table('purchase_items')->update(['purchase_id' => $theirs['id']])],
    'produit' => [fn (array $theirs) => DB::table('purchase_items')->update(['product_id' => $theirs['items'][0]['product_id']])],
]);

test('la facture du fournisseur se joint a l achat, et ses changements sont journalises', function () {
    Storage::fake('private');
    $id = purchase($this->company)->json('data.id');
    $this->company->post("purchases/{$id}/documents", ['type' => 'invoice', 'file' => UploadedFile::fake()->image('facture.png')], 'staff')->assertCreated();
    $this->company->get("purchases/{$id}/documents", 'accountant')->assertOk()->assertJsonCount(1, 'data');
    $this->company->post("purchases/{$id}/documents", ['type' => 'invoice', 'file' => UploadedFile::fake()->image('x.png')], 'accountant')->assertForbidden();

    $this->company->put("purchases/{$id}", ['discount_amount' => '5'], 'manager')->assertOk();
    $log = DB::table('audit_logs')->where('auditable_id', $id)->where('event', 'updated')->sole();
    expect($log->user_id)->toBe($this->company->members['manager']->id)
        ->and(json_decode($log->old_values, true)['total_amount'])->toBe('100.000000')
        ->and(json_decode($log->new_values, true)['total_amount'])->toBe('95.000000');
});
