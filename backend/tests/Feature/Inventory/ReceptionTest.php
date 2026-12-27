<?php

use App\Models\Purchase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
    $this->purchase = fn (string $id) => $this->company->get("purchases/{$id}")->assertOk()->json('data');
});

afterEach(fn () => expectBalancedStock());

test('un achat arrive en plusieurs fois, et les pieces jamais arrivees n\'entrent pas en stock', function () {
    // 10 cartons de 40 pour 25 000 DZD : 62,50 la piece
    $id = purchase($this->company, ['items' => [['product_id' => $this->product]]])->json('data.id');
    $item = ($this->purchase)($id)['items'][0]['id'];
    $of = fn (string $quantity, ?string $unit = null) => ['items' => [['purchase_item_id' => $item, 'quantity' => $quantity, 'unit_id' => $unit]]];

    receive($this->company, $id, $of('4', unit('ctn')))->assertCreated()
        ->assertJsonPath('data.0.items.0.quantity', '160.000000')->assertJsonPath('data.0.warehouse.name', 'Dépôt principal');
    expect(($this->purchase)($id))->status->toBe('partial')->received_date->toBeNull()->is_editable->toBeFalse()
        ->and(($this->purchase)($id)['items'][0])->quantity_received->toBe('160.000000')->quantity_missing->toBe('0.000000')
        ->and(level($this->company, $this->product))->on_hand->toBe('160.000000')->value_dzd->toBe('10000.000000');

    receive($this->company, $id, $of('241'))->assertStatus(422)->assertJsonValidationErrors('items.0.quantity');
    receive($this->company, $id, $of('1.5'))->assertStatus(422)->assertJsonValidationErrors('items.0.quantity');
    receive($this->company, $id, $of('0'))->assertStatus(422)->assertJsonValidationErrors('items');
    receive($this->company, $id, $of('1', unit('kg')))->assertStatus(422)->assertJsonValidationErrors('items.0.unit_id');

    // 230 arrivent, 10 ne viendront jamais : leur cout reste a leur charge
    receive($this->company, $id, [...$of('230'), 'received_date' => '2026-12-23', 'rest' => 'missing'])->assertCreated();
    expect(($this->purchase)($id))->status->toBe('received')->received_date->toBe('2026-12-23')
        ->and(($this->purchase)($id)['items'][0])->quantity_received->toBe('390.000000')->quantity_missing->toBe('10.000000')
        ->and(level($this->company, $this->product))->on_hand->toBe('390.000000')->value_dzd->toBe('24375.000000')->average_cost_dzd->toBe('62.500000');

    receive($this->company, $id)->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');
});

test('sans detail, tout ce qui reste arrive au cout de revient complet', function () {
    $id = ordered($this->company, $this->product, '100', '50', ['shipping_cost' => '1000']);
    $this->company->post('expenses', ['purchase_id' => $id, 'expense_category_id' => category('transport-shipping'), 'expense_date' => '2026-12-10', 'currency_id' => currency('DZD'), 'amount' => '500'])->assertCreated();

    receive($this->company, $id, [], 'staff')->assertCreated();
    expect(lots($this->company, $this->product))->toBe(['100 a 65']);

    $this->company->get('inventory/movements')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.type', 'in')
        ->assertJsonPath('data.0.source.code', ($this->purchase)($id)['code'])->assertJsonPath('data.0.quantity', '100.000000')
        ->assertJsonPath('data.0.total_cost_dzd', '6500.000000')->assertJsonPath('data.0.created_by', $this->company->members['staff']->name);
});

test('changer le statut de l\'achat recoit ou retire toute la marchandise', function () {
    $id = ordered($this->company, $this->product, '10', '100');
    $to = fn (string $status, array $data = []) => $this->company->put("purchases/{$id}/status", ['status' => $status, ...$data]);

    $to('received', ['received_date' => '2026-12-22'])->assertOk()->assertJsonPath('data.status', 'received');
    expect(level($this->company, $this->product)['on_hand'])->toBe('10.000000');

    $to('ordered')->assertOk()->assertJsonPath('data.status', 'ordered')->assertJsonPath('data.received_date', null)->assertJsonPath('data.is_editable', true);
    expect(level($this->company, $this->product)['on_hand'])->toBe('0')
        ->and(($this->purchase)($id)['items'][0]['quantity_received'])->toBe('0.000000');

    // L'annulation est un mouvement de plus, pas un effacement
    $this->company->get('inventory/movements')->assertJsonPath('data.*.quantity', ['-10.000000', '10.000000']);
});

test('une reception s\'annule tant que rien n\'en est sorti', function () {
    $id = purchase($this->company, ['items' => [['product_id' => $this->product]]])->json('data.id');
    $item = ($this->purchase)($id)['items'][0]['id'];
    $first = receive($this->company, $id, ['items' => [['purchase_item_id' => $item, 'quantity' => '100']]])->json('data.0.id');
    $second = receive($this->company, $id, ['received_date' => '2026-12-22'])->json('data.0.id');
    $cancel = fn (string $reception, array $data = ['reason' => 'Erreur de saisie']) => $this->company->post("purchases/{$id}/receptions/{$reception}/cancel", $data);

    $cancel($second, [])->assertStatus(422)->assertJsonValidationErrors('reason');
    $cancel($second)->assertOk()->assertJsonPath('data.0.cancel_reason', 'Erreur de saisie');
    expect(($this->purchase)($id))->status->toBe('partial')->and(level($this->company, $this->product)['on_hand'])->toBe('100.000000');
    $cancel($second)->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');

    adjust($this->company, $this->product, ['quantity' => '1'])->assertCreated();
    $cancel($first)->assertStatus(409)->assertJsonPath('error.code', 'STOCK_USED');
    $this->company->put("purchases/{$id}/status", ['status' => 'ordered'])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_USED');
    expect(($this->purchase)($id))->status->toBe('partial')->and(level($this->company, $this->product)['on_hand'])->toBe('99.000000');

    // Un achat dont une partie est en stock ne s'annule pas
    $this->company->put("purchases/{$id}/status", ['status' => 'cancelled', 'reason' => 'Non'])->assertStatus(409);
});

test('au cout moyen, une reception dont le cout a servi a une sortie ne s\'annule plus', function () {
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertOk();
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    $id = ordered($this->company, $this->product, '10', '200');
    $reception = receive($this->company, $id, ['received_date' => '2026-12-22'])->json('data.0.id');
    adjust($this->company, $this->product, ['quantity' => '4'])->assertCreated(); // sortie de l'autre lot, mais au cout moyen des deux

    $this->company->post("purchases/{$id}/receptions/{$reception}/cancel", ['reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_USED');
});

test('annuler une reception au cout moyen rend leur cout aux autres pieces', function () {
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertOk();
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    $id = ordered($this->company, $this->product, '30', '200');
    $reception = receive($this->company, $id, ['received_date' => '2026-12-22'])->json('data.0.id');
    expect(lots($this->company, $this->product))->toBe(['10 a 175', '30 a 175']);

    $this->company->post("purchases/{$id}/receptions/{$reception}/cancel", ['reason' => 'Erreur'])->assertOk();
    expect(lots($this->company, $this->product))->toBe(['10 a 100']);
});

test('un produit dont le stock n\'est pas suivi se recoit sans creer de lot', function () {
    $service = boxedProduct($this->company, ['name' => 'Emballage', 'track_inventory' => false]);
    $id = ordered($this->company, $service, '5', '10');
    receive($this->company, $id)->assertCreated();

    expect(($this->purchase)($id)['status'])->toBe('received')->and(DB::table('inventory_batches')->count())->toBe(0);
    $this->company->get("inventory/stock/{$service}")->assertNotFound();
    adjust($this->company, $service, ['type' => 'increase', 'reason' => 'found', 'quantity' => '1'])->assertStatus(422)->assertJsonValidationErrors('product_id');
});

test('un brouillon recu directement entre en stock a son cout de revient', function () {
    $id = ordered($this->company, $this->product, '10', '100', ['status' => 'draft']);
    receive($this->company, $id)->assertCreated();

    expect(lots($this->company, $this->product))->toBe(['10 a 100'])->and(($this->purchase)($id)['status'])->toBe('received');
});

test('les achats recus avant le module Stock y entrent une seule fois, a leur date', function () {
    $id = ordered($this->company, $this->product, '10', '100');
    $other = ordered($this->company, $this->product, '3', '100');
    DB::table('purchases')->where('id', $id)->update(['status' => 'received', 'received_date' => '2026-12-05']);

    foreach (['1 achat', '0 achat'] as $message) {
        expect(Artisan::call('stock:receive-past'))->toBe(0)->and(Artisan::output())->toContain($message);
    }
    expect(level($this->company, $this->product)['on_hand'])->toBe('10.000000')
        ->and($this->company->get("inventory/batches?product_id={$this->product}")->json('data.0.received_date'))->toBe('2026-12-05')
        ->and(($this->purchase)($id))->received_date->toBe('2026-12-05')
        ->and(($this->purchase)($other)['status'])->toBe('ordered');
});

test('le journal d\'activite garde la trace des receptions et de leur annulation', function () {
    $id = ordered($this->company, $this->product, '10', '100');
    $reception = receive($this->company, $id, [], 'staff')->json('data.0.id');
    $this->company->post("purchases/{$id}/receptions/{$reception}/cancel", ['reason' => 'Erreur'], 'manager')->assertOk();

    $entries = DB::table('audit_logs')->where('auditable_id', $reception)->orderBy('created_at')->pluck('event')->all();
    expect($entries)->toEqualCanonicalizing(['created', 'updated']);
});

test('apres une reception annulee, une ligne de l\'achat peut encore etre retiree', function () {
    $other = boxedProduct($this->company, ['name' => 'Lampe']);
    $id = purchase($this->company, ['items' => [['product_id' => $this->product], ['product_id' => $other]]])->assertCreated()->json('data.id');
    $reception = receive($this->company, $id)->assertCreated()->json('data.0.id');
    $this->company->post("purchases/{$id}/receptions/{$reception}/cancel", ['reason' => 'Mauvais bon'])->assertOk();

    $kept = collect(($this->purchase)($id)['items'])->firstWhere('product_id', $this->product);
    $this->company->put("purchases/{$id}", ['items' => [collect($kept)->only(['id', 'product_id', 'unit_id', 'quantity', 'unit_price'])->all()]])
        ->assertOk()->assertJsonCount(1, 'data.items');

    // Le bon annule reste lisible, meme sans sa ligne
    $this->company->get("purchases/{$id}/receptions")->assertOk()->assertJsonCount(2, 'data.0.items');
});
