<?php

use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create('manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '120', '2026-12-22');
    // 15 pieces a 150 : 10 du premier lot, 5 du second
    $this->sold = fn (array $data = []) => sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '15']], ...$data])->assertCreated()->json('data');
    $this->giveBack = fn (array $sale, array $line, array $data = [], string $as = 'owner') => $this->company->post("sales/{$sale['id']}/returns", [
        'return_date' => '2026-12-24', 'reason' => 'defective', 'items' => [['sale_item_id' => $sale['items'][0]['id'], ...$line]], ...$data,
    ], $as);
});

afterEach(fn () => expectBalancedStock());

test('les pieces rendues reviennent dans leur lot, a leur cout, et le profit suit', function () {
    $sale = ($this->sold)(); // vendu 2250, cout 1600

    // 6 pieces : les 5 du second lot, puis 1 du premier
    ($this->giveBack)($sale, ['quantity' => '6'])->assertCreated()
        ->assertJsonPath('data.returned_amount', '900.000000')->assertJsonPath('data.balance_due', '1350.000000')
        ->assertJsonPath('data.revenue', '1350.000000')->assertJsonPath('data.cost_of_goods', '900.000000')->assertJsonPath('data.gross_profit', '450.000000')
        ->assertJsonPath('data.returns.0.code', 'RET-0001')->assertJsonPath('data.returns.0.items.0.quantity', '6.000000')
        ->assertJsonPath('data.items.0.quantity_returned', '6.000000')->assertJsonPath('data.items.0.unit_cost_dzd', '106.666667');
    expect(lots($this->company, $this->product))->toBe(['1 a 100', '10 a 120']);

    // Jamais plus que ce qui a ete vendu, meme en plusieurs fois
    ($this->giveBack)($sale, ['quantity' => '10'])->assertStatus(422)->assertJsonValidationErrors(['items.0.quantity' => '9 more']);
    ($this->giveBack)($sale, ['quantity' => '9'])->assertCreated()->assertJsonPath('data.balance_due', '0.000000')
        ->assertJsonPath('data.gross_profit', '0.000000')->assertJsonPath('data.cost_of_goods', '0.000000');
    expect(lots($this->company, $this->product))->toBe(['10 a 100', '10 a 120'])
        ->and($this->company->get('dashboard')->json('overview.revenue.total'))->toBe('0.000000');
    ($this->giveBack)($sale, ['quantity' => '1'])->assertStatus(422);
    $this->company->get('inventory/movements?type=return')->assertJsonPath('data.0.source.id', $sale['id'])->assertJsonPath('data.0.source.code', 'RET-0002');
});

test('rendre en trois fois redonne exactement le montant de la ligne, remise et taxe comprises', function () {
    $sale = sale($this->company, ['discount_amount' => '10', 'tax_amount' => '7', 'shipping_cost' => '50', 'items' => [['product_id' => $this->product, 'quantity' => '3', 'unit_price' => '33.33']]])->json('data');

    foreach (['1', '1', '1'] as $quantity) {
        $last = ($this->giveBack)($sale, ['quantity' => $quantity])->assertCreated()->json('data');
    }
    // 99,99 - 10 + 7 = 96,99 ; la livraison a bien eu lieu, elle reste due
    expect($last)->returned_amount->toBe('96.990000')->balance_due->toBe('50.000000')->revenue->toBe('0.000000')
        ->and(sumOf($last['returns'], 'amount'))->toBe('96.990000');
});

test('une piece abimee ne revient pas en stock et son cout reste perdu', function () {
    $sale = ($this->sold)();
    ($this->giveBack)($sale, ['quantity' => '5', 'restock' => false])->assertCreated()
        ->assertJsonPath('data.revenue', '1500.000000')->assertJsonPath('data.cost_of_goods', '1600.000000')->assertJsonPath('data.gross_profit', '-100.000000');
    expect(level($this->company, $this->product)['on_hand'])->toBe('5.000000');

    // Les pieces perdues ne peuvent pas etre rendues une seconde fois : les suivantes sortent du premier lot
    ($this->giveBack)($sale, ['quantity' => '2'])->assertCreated()->assertJsonPath('data.cost_of_goods', '1400.000000');
    expect(lots($this->company, $this->product))->toBe(['2 a 100', '5 a 120']);
});

test('un carton rendu se compte avec le contenu du jour de la vente', function () {
    stocked($this->company, $this->product, '80', '100');
    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '2', 'unit_id' => unit('ctn'), 'unit_price' => '6000']]])->json('data');
    $this->company->put("products/{$this->product}", ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '50']]])->assertOk();

    ($this->giveBack)($sale, ['quantity' => '1', 'unit_id' => unit('ctn')])->assertCreated()
        ->assertJsonPath('data.returned_amount', '6000.000000')->assertJsonPath('data.items.0.quantity_returned', '40.000000');
});

test('rembourser : jamais plus que ce que l\'on doit au client', function () {
    $sale = ($this->sold)(['payment' => cash('2250')]);
    $this->company->post("sales/{$sale['id']}/payments", [...cash('1'), 'type' => 'refund'])->assertStatus(422)->assertJsonValidationErrors('amount');

    ($this->giveBack)($sale, ['quantity' => '2'], ['refund' => cash('300.01')])->assertStatus(422)->assertJsonValidationErrors('refund.amount');
    expect(DB::table('sale_returns')->count())->toBe(0);

    ($this->giveBack)($sale, ['quantity' => '2'], ['refund' => cash('100')])->assertCreated()
        ->assertJsonPath('data.balance_due', '-200.000000')->assertJsonPath('data.payment_status', 'refund_due')->assertJsonPath('data.payments.1.type', 'refund');
    $this->company->get('sales?payment_status=refund_due')->assertJsonPath('data.*.id', [$sale['id']])->assertJsonPath('totals.balance_due', '0');

    $refund = $this->company->post("sales/{$sale['id']}/payments", [...cash('200'), 'type' => 'refund'])->assertCreated()
        ->assertJsonPath('data.balance_due', '0.000000')->assertJsonPath('data.paid_amount', '1950.000000')->json('data.payments.2.id');

    // Un paiement en partie rendu ne s'annule pas avant son remboursement
    $this->company->post("sales/{$sale['id']}/payments/{$sale['payments'][0]['id']}/cancel", ['reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_REFUNDS');
    $this->company->post("sales/{$sale['id']}/payments/{$refund}/cancel", ['reason' => 'Erreur'])->assertOk()->assertJsonPath('data.balance_due', '-200.000000');
});

test('annuler un retour reprend les pieces, sauf si elles sont reparties', function () {
    $sale = ($this->sold)();
    $return = ($this->giveBack)($sale, ['quantity' => '6'])->json('data.returns.0.id');
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'cancelled', 'reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_RETURNS');

    $this->company->post("sales/{$sale['id']}/returns/{$return}/cancel", ['reason' => 'Le client les garde'])->assertOk()
        ->assertJsonPath('data.balance_due', '2250.000000')->assertJsonPath('data.gross_profit', '650.000000')->assertJsonPath('data.items.0.quantity_returned', '0.000000');
    expect(lots($this->company, $this->product))->toBe(['5 a 120']);
    $this->company->post("sales/{$sale['id']}/returns/{$return}/cancel", ['reason' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');

    // Rendues puis revendues : l'annulation n'a plus de sens
    $again = ($this->giveBack)($sale, ['quantity' => '6'])->json('data.returns.1.id');
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '11']]])->assertCreated();
    $this->company->post("sales/{$sale['id']}/returns/{$again}/cancel", ['reason' => 'Trop tard'])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_USED');
});

test('apres un retour annule, la vente peut etre rouverte et sa ligne retiree', function () {
    $sale = ($this->sold)();
    $return = ($this->giveBack)($sale, ['quantity' => '6'])->json('data.returns.0.id');
    $this->company->post("sales/{$sale['id']}/returns/{$return}/cancel", ['reason' => 'Erreur'])->assertOk();
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'draft'])->assertOk();

    $this->company->put("sales/{$sale['id']}", ['items' => [['product_id' => $this->product, 'unit_id' => unit('pcs'), 'quantity' => '1', 'unit_price' => '150']]])->assertOk()
        ->assertJsonPath('data.returns.0.items.0.product', null)->assertJsonPath('data.returns.0.items.0.quantity', '6.000000');
    expect(lots($this->company, $this->product))->toBe(['10 a 100', '10 a 120']);
});

test('dans un autre depot, les pieces rendues forment un lot qui suit encore leur achat', function () {
    $shop = warehouse($this->company, 'Boutique');
    $sale = ($this->sold)();
    ($this->giveBack)($sale, ['quantity' => '2'], ['warehouse_id' => $shop])->assertCreated();
    expect(level($this->company, $this->product, "warehouse_id={$shop}")['on_hand'])->toBe('2.000000');

    $lot = $this->company->get("inventory/batches?warehouse_id={$shop}")->json('data.0');
    expect($lot['unit_cost_dzd'])->toBe('120.000000')->and($lot['received_date'])->toBe('2026-12-22');
    expense($this->company, ['purchase_id' => $lot['purchase']['id'], 'expense_date' => '2026-12-25', 'amount' => '100'])->assertCreated();
    expect($this->company->get("inventory/batches?warehouse_id={$shop}")->json('data.0.unit_cost_dzd'))->toBe('130.000000');

    // Leur cout a change en stock : on ne peut plus faire comme si elles n'etaient jamais revenues
    $return = $this->company->get("sales/{$sale['id']}")->json('data.returns.0.id');
    $this->company->post("sales/{$sale['id']}/returns/{$return}/cancel", ['reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_USED');
});

test('au cout moyen, un retour rend les pieces a leur cout de sortie et recalcule la moyenne', function () {
    $product = boxedProduct($this->company, ['name' => 'Lampe', 'costing_method' => 'WAC']);
    stocked($this->company, $product, '10', '100', '2026-12-20');
    $sale = sale($this->company, ['items' => [['product_id' => $product, 'quantity' => '6']]])->json('data');
    stocked($this->company, $product, '6', '200', '2026-12-23'); // 4 a 100 et 6 a 200 : moyenne 160
    expect(level($this->company, $product)['value_dzd'])->toBe('1600.000000');

    $return = $this->company->post("sales/{$sale['id']}/returns", ['return_date' => '2026-12-24', 'reason' => 'changed_mind', 'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => '6']]])->assertCreated()->json('data.returns.0.id');
    // 1600 + 6 x 100 = 2200 pour 16 pieces
    expect(level($this->company, $product))->on_hand->toBe('16.000000')->value_dzd->toBe('2200.000000');

    $this->company->post("sales/{$sale['id']}/returns/{$return}/cancel", ['reason' => 'Erreur'])->assertOk();
    expect(level($this->company, $product))->on_hand->toBe('10.000000')->value_dzd->toBe('1600.000000');
});

test('dates, motif et ligne d\'une autre vente sont verifies', function () {
    [$sale, $other] = [($this->sold)(), sale($this->company, ['items' => [['product_id' => $this->product]]])->json('data')];

    ($this->giveBack)($sale, ['quantity' => '1'], ['return_date' => '2026-12-22'])->assertStatus(422)->assertJsonValidationErrors('return_date');
    ($this->giveBack)($sale, ['quantity' => '1'], ['reason' => 'nimporte'])->assertStatus(422)->assertJsonValidationErrors('reason');
    ($this->giveBack)($sale, ['quantity' => '0'])->assertStatus(422)->assertJsonValidationErrors('items');
    ($this->giveBack)($sale, ['quantity' => '1', 'sale_item_id' => $other['items'][0]['id']])->assertStatus(422)->assertJsonValidationErrors('items.0.sale_item_id');
});

test('reprendre et rembourser sont deux droits distincts', function () {
    $sale = ($this->sold)(['payment' => cash('2250')]);
    foreach (['staff', 'accountant'] as $role) {
        ($this->giveBack)($sale, ['quantity' => '1'], [], $role)->assertForbidden();
    }
    // Un role maison qui reprend sans toucher a la caisse
    $permissions = DB::table('permissions')->whereIn('name', ['view_sales', 'manage_returns'])->pluck('id')->all();
    $this->company->post('roles', ['name' => 'Service apres-vente', 'permissions' => $permissions])->assertCreated();
    DB::table('workspace_members')->where('user_id', $this->company->members['staff']->id)->update(['role_id' => DB::table('roles')->where('name', 'Service apres-vente')->value('id')]);

    ($this->giveBack)($sale, ['quantity' => '1'], ['refund' => cash('150')], 'staff')->assertForbidden();
    ($this->giveBack)($sale, ['quantity' => '1'], [], 'staff')->assertCreated();
    ($this->giveBack)($sale, ['quantity' => '1'], ['refund' => cash('150')], 'manager')->assertCreated();
});
