<?php

require_once __DIR__ . '/../Sales/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->overview = fn (string $query = 'from=2026-12-01&to=2026-12-26', string $as = 'owner') => $this->company->get("profitability?{$query}", $as)->assertOk()->json('data');
    $this->giveBack = fn (array $sale, string $quantity, array $data = []) => $this->company->post("sales/{$sale['id']}/returns", [
        'return_date' => '2026-12-24', 'reason' => 'defective', 'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => $quantity, 'restock' => $data['restock'] ?? true]],
    ])->assertCreated();
});

test('le benefice net compte chaque dinar une seule fois', function () {
    $product = boxedProduct($this->company);
    $purchase = stocked($this->company, $product, '100', '100', '2026-12-20');
    $sale = sale($this->company, ['items' => [['product_id' => $product, 'quantity' => '40']]])->assertCreated()->json('data');
    ($this->giveBack)($sale, '4');
    expect(($this->overview)()['total'])->revenue->toBe('5400.000000')->cost_of_goods->toBe('3600.000000')->gross_profit->toBe('1800.000000')
        ->margin_percentage->toBe('33.333333')->markup_percentage->toBe('50.000000')->net_profit->toBe('1800.000000');

    // 1 000 de transport connus apres la vente : 10 par piece, dont 36 deja vendues
    expense($this->company, ['purchase_id' => $purchase, 'amount' => '1000', 'expense_category_id' => category('transport-shipping')])->assertCreated();
    // Deux pieces cassees, au cout de 110
    adjust($this->company, $product, ['quantity' => '2', 'adjustment_date' => '2026-12-25'])->assertCreated();
    // 500 de loyer, qu'aucun produit ne porte ; une depense refusee ou en attente ne compte pas
    expense($this->company, ['amount' => '500', 'allocation_type' => 'none'])->assertCreated();
    expense($this->company, ['amount' => '999'], 'staff')->assertCreated();

    $data = ($this->overview)();
    expect($data['total'])->gross_profit->toBe('1800.000000')->late_costs->toBe('360.000000')->stock_losses->toBe('220.000000')
        ->other_expenses->toBe('500.000000')->net_profit->toBe('720.000000')->net_margin_percentage->toBe('13.333333')
        // Le transport, entierement porte par les montres, n'a pas de ligne a zero
        ->and($data['other_expenses_by_category'])->toHaveCount(1)->{0}->category->slug->toBe('travel-accommodation');
    // Preuve : ventes - tout ce qui a ete depense + ce qui reste en stock
    $stock = $this->company->get('inventory/valuation')->json('data.total_dzd');
    expect($stock)->toBe('6820.000000')->and(5400 - 10000 - 1000 - 500 + 6820)->toBe(720);
});

test('un stock de depart n\'est pas un gain, une piece rendue cassee reste un cout', function () {
    $product = boxedProduct($this->company);
    adjust($this->company, $product, ['type' => 'increase', 'reason' => 'opening', 'quantity' => '10', 'unit_cost' => '100', 'adjustment_date' => '2026-12-20'])->assertCreated();
    $sale = sale($this->company, ['items' => [['product_id' => $product, 'quantity' => '5']]])->assertCreated()->json('data');
    ($this->giveBack)($sale, '1', ['restock' => false]);

    expect(($this->overview)()['total'])->revenue->toBe('600.000000')->cost_of_goods->toBe('500.000000')->stock_losses->toBe('0.000000')->net_profit->toBe('100.000000');
});

test('chaque operation compte dans son mois, et le total est la somme des mois', function () {
    $product = boxedProduct($this->company);
    stocked($this->company, $product, '100', '100', '2026-11-05', ['order_date' => '2026-11-01']);
    $sale = sale($this->company, ['sale_date' => '2026-11-10', 'items' => [['product_id' => $product, 'quantity' => '10']], 'payment' => cash('1000')])->assertCreated()->json('data');
    ($this->giveBack)($sale, '2');
    sale($this->company, ['sale_date' => '2026-12-02', 'items' => [['product_id' => $product, 'quantity' => '4']]])->assertCreated();

    $data = ($this->overview)('from=2026-10-15&to=2026-12-26');
    expect(array_column($data['months'], 'revenue', 'month'))->toBe(['2026-10' => '0.000000', '2026-11' => '1500.000000', '2026-12' => '300.000000'])
        ->and(sumOf($data['months'], 'revenue'))->toBe($data['total']['revenue'])->and(sumOf($data['months'], 'net_profit'))->toBe($data['total']['net_profit'])
        // L'argent recu suit la date du paiement, pas celle de la vente
        ->and($data['total'])->collected->toBe('1000.000000')->paid_purchases->toBe('0.000000')->cash_flow->toBe('1000.000000')
        ->and(($this->overview)('from=2026-12-01&to=2026-12-26')['total']['revenue'])->toBe('300.000000');

    $this->company->get('profitability?from=2020-01-01&to=2026-12-26')->assertJsonValidationErrorFor('from');
    $this->company->get('profitability?from=2026-12-02&to=2026-12-01')->assertJsonValidationErrorFor('to');
    $this->company->get('profitability')->assertOk()->assertJsonCount(12, 'data.months');
});

test('les produits se classent par benefice, frais tardifs compris', function () {
    $watch = boxedProduct($this->company);
    $strap = boxedProduct($this->company, ['name' => 'Bracelet']);
    $purchase = stocked($this->company, $watch, '10', '100');
    stocked($this->company, $strap, '10', '10');
    sale($this->company, ['items' => [['product_id' => $watch, 'quantity' => '10'], ['product_id' => $strap, 'quantity' => '10', 'unit_price' => '40']]])->assertCreated();
    expense($this->company, ['purchase_id' => $purchase, 'amount' => '300'])->assertCreated();

    // Montre : 1 500 - 1 000 - 300 ; bracelet : 400 - 100
    $this->company->get('profitability/products')->assertOk()->assertJsonPath('data.*.product.name', ['Bracelet', 'Montre'])
        ->assertJsonPath('data.0.gross_profit', '300.000000')->assertJsonPath('data.0.margin_percentage', '75.000000')
        ->assertJsonPath('data.1.gross_profit', '200.000000')->assertJsonPath('data.1.late_costs', '300.000000')->assertJsonPath('data.1.margin_percentage', '13.333333');
    $this->company->get('profitability/products?sort=-revenue')->assertJsonPath('data.*.product.name', ['Montre', 'Bracelet']);
    $this->company->get('profitability/products?search=brac')->assertJsonPath('meta.total', 1);
});

test('un voyage se compare a tout ce qu\'il a coute, et a ce qu\'il lui reste a vendre', function () {
    $trip = $this->company->post('trips', ['name' => 'Istanbul', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->assertCreated()->json('data.id');
    $product = boxedProduct($this->company);
    // 25 000 de marchandise pour 400 pieces, 5 000 propres a l'achat, 10 000 pour tout le voyage : 100 la piece
    $purchase = purchase($this->company, ['trip_id' => $trip, 'items' => [['product_id' => $product]]])->assertCreated()->json('data.id');
    expense($this->company, ['purchase_id' => $purchase, 'amount' => '5000'])->assertCreated();
    expense($this->company, ['trip_id' => $trip, 'amount' => '10000'])->assertCreated();
    $row = fn () => $this->company->get("profitability/trips/{$trip}")->assertOk()->json('data');

    // Rien n'est encore arrive : tout reste a vendre, sans prix decide
    expect($row())->purchase_costs->toBe('25000.000000')->direct_expenses->toBe('5000.000000')->shared_expenses->toBe('10000.000000')->total_cost->toBe('40000.000000')
        ->revenue->toBe('0.000000')->net_result->toBe('-40000.000000')->remaining_quantity->toBe('400.000000')->remaining_value->toBe('40000.000000')->unpriced_quantity->toBe('400.000000')
        ->margin_percentage->toBeNull();

    receive($this->company, $purchase)->assertCreated();
    $this->company->put("products/{$product}/prices", ['prices' => [['unit_id' => unit('pcs'), 'price' => '150']]])->assertOk();
    $sale = sale($this->company, ['items' => [['product_id' => $product, 'quantity' => '100']]])->assertCreated()->json('data');
    ($this->giveBack)($sale, '20');

    expect($row())->sold_quantity->toBe('80.000000')->revenue->toBe('12000.000000')->cost_of_goods->toBe('8000.000000')->gross_profit->toBe('4000.000000')
        ->margin_percentage->toBe('33.333333')->net_result->toBe('-28000.000000')->recovered_percentage->toBe('30.000000')
        ->remaining_quantity->toBe('320.000000')->remaining_value->toBe('32000.000000')->unpriced_quantity->toBe('0.000000')
        // 12 000 + 320 x 150 - 40 000
        ->expected_result->toBe('20000.000000');

    // Un autre voyage, sans achat, ne prend rien au premier ; un voyage annule n'est pas compare
    $this->company->post('trips', ['name' => 'Yiwu', 'destination_country' => 'CN', 'currency_id' => currency('EUR'), 'departure_date' => '2026-01-10'])->assertCreated();
    $this->company->get('profitability/trips?sort=-expected_result')->assertOk()->assertJsonPath('data.*.trip.name', ['Istanbul', 'Yiwu'])->assertJsonPath('data.1.total_cost', '0.000000');
});

test('la marchandise transferee ou revendue apres un retour reste celle de son voyage', function () {
    $trip = $this->company->post('trips', ['name' => 'Istanbul', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->json('data.id');
    $product = boxedProduct($this->company);
    $purchase = stocked($this->company, $product, '10', '100', '2026-12-20', ['trip_id' => $trip]);
    $from = $this->company->get('warehouses')->json('data.0.id');
    $to = warehouse($this->company);
    transfer($this->company, $product, $from, $to, '6')->assertCreated();
    $sale = sale($this->company, ['warehouse_id' => $to, 'items' => [['product_id' => $product, 'quantity' => '6']]])->assertCreated()->json('data');
    expense($this->company, ['purchase_id' => $purchase, 'amount' => '100'])->assertCreated();
    // Revient a son ancien cout de 100 ; l'achat en est a 110
    ($this->giveBack)($sale, '2');

    $row = $this->company->get("profitability/trips/{$trip}")->json('data');
    expect($row)->sold_quantity->toBe('4.000000')->revenue->toBe('600.000000')->cost_of_goods->toBe('400.000000')->late_costs->toBe('40.000000')
        ->remaining_quantity->toBe('6.000000')->remaining_value->toBe('640.000000');
});

test('seuls les roles qui voient les couts lisent la rentabilite', function () {
    foreach (['profitability', 'profitability/products', 'profitability/trips'] as $path) {
        foreach (['owner', 'admin', 'manager', 'accountant'] as $role) {
            $this->company->get($path, $role)->assertOk();
        }
        $this->company->get($path, 'staff')->assertForbidden();
    }
});

test('une autre entreprise ne voit aucun de ces chiffres', function () {
    $trip = $this->company->post('trips', ['name' => 'Istanbul', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->json('data.id');
    $product = boxedProduct($this->company);
    stocked($this->company, $product, '10', '100', '2026-12-20', ['trip_id' => $trip]);
    sale($this->company, ['items' => [['product_id' => $product, 'quantity' => '5']], 'payment' => cash('750')])->assertCreated();
    expense($this->company, ['amount' => '500', 'allocation_type' => 'none'])->assertCreated();
    $other = Company::create();

    $total = $other->get('profitability')->assertOk()->json('data.total');
    expect(array_unique(array_filter($total, fn ($value) => $value !== null)))->toBe(['revenue' => '0.000000']);
    $other->get('profitability/products')->assertJsonPath('meta.total', 0);
    $other->get('profitability/trips')->assertJsonPath('meta.total', 0);
    $other->get("profitability/trips/{$trip}")->assertNotFound();
});
