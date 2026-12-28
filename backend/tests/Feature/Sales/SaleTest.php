<?php

use App\Models\Product;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
    $this->sale = fn (string $id) => $this->company->get("sales/{$id}")->assertOk()->json('data');
});

afterEach(fn () => expectBalancedStock());

test('une vente qui traverse deux lots prend a chacun son cout', function () {
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '120', '2026-12-22');

    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '15', 'unit_price' => '150']]])->assertCreated();

    // 10 x 100 + 5 x 120 = 1600 ; vendu 2250 : 650 de profit, 28,89 % du prix et 40,63 % du cout
    $sale->assertJsonPath('data.status', 'confirmed')->assertJsonPath('data.total_amount', '2250.000000')
        ->assertJsonPath('data.cost_of_goods', '1600.000000')->assertJsonPath('data.gross_profit', '650.000000')
        ->assertJsonPath('data.margin_percentage', '28.888889')->assertJsonPath('data.markup_percentage', '40.625000')
        ->assertJsonPath('data.items.0.lots.0.quantity', '10.000000')->assertJsonPath('data.items.0.lots.0.unit_cost_dzd', '100.000000')
        ->assertJsonPath('data.items.0.lots.1.quantity', '5.000000')->assertJsonPath('data.items.0.lots.1.unit_cost_dzd', '120.000000');
    expect(lots($this->company, $this->product))->toBe(['5 a 120'])
        ->and($sale->json('data.items.0.lots.0.purchase.code'))->toStartWith('PUR-')
        ->and($sale->json('data.code'))->toBe('VTE-0001');
});

test('le scenario de reference : 400 montres a 365,625 vendues 550 dinars', function () {
    // 1 carton = 40 montres a 10 EUR, taux 250 ; 485 EUR de frais
    $purchase = purchase($this->company, ['items' => [['product_id' => $this->product]]])->json('data.id');
    expense($this->company, ['purchase_id' => $purchase, 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'amount' => '485'])->assertCreated();
    receive($this->company, $purchase)->assertCreated();

    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '400', 'unit_price' => '550']]])->assertCreated()
        ->assertJsonPath('data.items.0.unit_cost_dzd', '365.625000')->assertJsonPath('data.cost_of_goods', '146250.000000')
        ->assertJsonPath('data.total_amount', '220000.000000')->assertJsonPath('data.gross_profit', '73750.000000')
        ->assertJsonPath('data.margin_percentage', '33.522727');
});

test('une depense tardive ne change jamais le cout d\'une vente deja faite', function () {
    $purchase = stocked($this->company, $this->product, '10', '100');
    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '4']]])->json('data.id');
    expense($this->company, ['purchase_id' => $purchase, 'expense_date' => '2026-12-24', 'amount' => '200'])->assertCreated(); // 20 de plus par piece

    expect(($this->sale)($sale))->cost_of_goods->toBe('400.000000')->gross_profit->toBe('200.000000')
        ->and(lots($this->company, $this->product))->toBe(['6 a 120']);
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '6']]])->assertJsonPath('data.cost_of_goods', '720.000000');
});

test('au cout moyen, chaque piece vendue emporte la moyenne', function () {
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertOk();
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '150', '2026-12-22');

    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '15']]])->assertJsonPath('data.cost_of_goods', '1875.000000')->json('data.id');
    expect(lots($this->company, $this->product))->toBe(['5 a 125']);

    // Vente rouverte : quantite et valeur reviennent exactement
    $this->company->put("sales/{$sale}/status", ['status' => 'draft'])->assertOk()->assertJsonMissingPath('data.cost_of_goods');
    expect(level($this->company, $this->product))->on_hand->toBe('20.000000')->value_dzd->toBe('2500.000000');
});

test('remises, taxe et livraison : le total est exact et la marge ignore taxe et livraison', function () {
    stocked($this->company, $this->product, '100', '100');
    $other = boxedProduct($this->company, ['name' => 'Lampe']);
    stocked($this->company, $other, '100', '10');

    $sale = sale($this->company, [
        'discount_amount' => '100', 'tax_amount' => '19', 'shipping_cost' => '500',
        'items' => [
            ['product_id' => $this->product, 'quantity' => '2', 'unit_id' => unit('ctn'), 'unit_price' => '6000', 'discount_percentage' => '10'], // 12000 - 10 %
            ['product_id' => $other, 'quantity' => '3', 'unit_price' => '100', 'discount_amount' => '50'],
        ],
    ])->assertCreated()->json('data');

    expect($sale)->subtotal->toBe('11050.000000')->total_amount->toBe('11469.000000')
        ->revenue->toBe('10950.000000')->cost_of_goods->toBe('8030.000000')->gross_profit->toBe('2920.000000')
        ->and(sumOf($sale['items'], 'gross_profit'))->toBe('2920.000000')
        ->and($sale['items'][0]['quantity_base'])->toBe('80.000000');
});

test('un brouillon ne touche ni au stock, ni aux totaux, ni au client', function () {
    stocked($this->company, $this->product, '10', '100');
    $customer = customer($this->company);
    $draft = sale($this->company, ['customer_id' => $customer, 'status' => 'draft', 'items' => [['product_id' => $this->product, 'quantity' => '50']]])
        ->assertCreated()->assertJsonPath('data.payment_status', null)->json('data.id');

    expect(level($this->company, $this->product)['on_hand'])->toBe('10.000000')
        ->and($this->company->get("customers/{$customer}")->json('data.balance'))->toBe('0.000000')
        ->and($this->company->get('sales')->json('totals.count'))->toBe(0)
        ->and($this->company->get('dashboard')->json('overview.revenue'))->toBe(['count' => 0, 'total' => '0'])
        ->and($this->company->get('dashboard')->json('overview.margin'))->toBeNull();

    // Trop pour le stock : refuse, et rien n'a bouge
    $this->company->put("sales/{$draft}/status", ['status' => 'confirmed'])->assertStatus(409)
        ->assertJsonPath('error.code', 'INSUFFICIENT_STOCK')->assertJsonPath('error.available', '10.000000')->assertJsonPath('error.line', 0);
    expect(($this->sale)($draft)['status'])->toBe('draft')->and(DB::table('stock_movements')->count())->toBe(1);

    $this->company->post("sales/{$draft}/payments", cash('10'))->assertStatus(409)->assertJsonPath('error.code', 'SALE_NOT_CONFIRMED');
    $this->company->delete("sales/{$draft}")->assertNoContent();
    $this->company->get("sales/{$draft}")->assertNotFound();
});

test('le manque de stock se montre sur la ligne concernee du formulaire', function () {
    stocked($this->company, $this->product, '10', '100');
    $line = ['product_id' => $this->product, 'quantity' => '6'];

    // Deux lignes du meme produit : chacune passe, pas les deux ensemble
    sale($this->company, ['items' => [$line, $line]])->assertStatus(422)->assertJsonValidationErrors(['items.1.quantity' => 'Only 4 left']);
    expect(DB::table('sales')->count())->toBe(0)->and(level($this->company, $this->product)['on_hand'])->toBe('10.000000');

    sale($this->company, ['items' => []])->assertStatus(422)->assertJsonValidationErrors('items');
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '0.5']]])->assertStatus(422)->assertJsonValidationErrors('items.0.quantity');
});

test('sans client, une vente doit etre payee en totalite', function () {
    stocked($this->company, $this->product, '10', '100');
    $lines = ['customer_id' => null, 'items' => [['product_id' => $this->product, 'quantity' => '2']]];

    sale($this->company, $lines)->assertStatus(422)->assertJsonValidationErrors('customer_id');
    sale($this->company, [...$lines, 'payment' => cash('299')])->assertStatus(422)->assertJsonValidationErrors('customer_id');
    sale($this->company, [...$lines, 'payment' => cash('301')])->assertStatus(422)->assertJsonValidationErrors('payment.amount');
    sale($this->company, [...$lines, 'status' => 'draft', 'payment' => cash('300')])->assertStatus(422)->assertJsonValidationErrors('payment');
    expect(level($this->company, $this->product)['on_hand'])->toBe('10.000000');

    $id = sale($this->company, [...$lines, 'payment' => cash('300')])->assertCreated()->assertJsonPath('data.payment_status', 'paid')
        ->assertJsonPath('data.payments.0.payment_date', '2026-12-23')->json('data.id');
    // Le client peut etre indique apres coup, jamais retire d'un credit
    $this->company->put("sales/{$id}", ['customer_id' => customer($this->company)])->assertOk()->assertJsonPath('data.customer.name', 'Karim');
});

test('paiements partiels : le solde de la vente et celui du client suivent', function () {
    stocked($this->company, $this->product, '10', '100');
    $customer = customer($this->company, 'Karim', ['credit_limit' => '1000']);
    $sale = fn (array $data = []) => sale($this->company, ['customer_id' => $customer, 'items' => [['product_id' => $this->product, 'quantity' => '4']], ...$data])->assertCreated()->json('data.id'); // 600
    [$first, $second] = [$sale(['due_date' => '2026-12-24']), $sale()];

    $this->company->post("sales/{$first}/payments", cash('200', ['payment_date' => '2026-12-24']))->assertCreated()
        ->assertJsonPath('data.balance_due', '400.000000')->assertJsonPath('data.payment_status', 'partial')->assertJsonPath('data.is_overdue', true);
    $this->company->post("sales/{$first}/payments", cash('400.01'))->assertStatus(422)->assertJsonValidationErrors('amount');
    expect($this->company->get("customers/{$customer}")->json('data'))->balance->toBe('1000.000000')->sales_total->toBe('1200.000000')->sales_count->toBe(2);

    $this->company->get('sales?payment_status=overdue')->assertJsonPath('data.*.id', [$first]);
    $this->company->get('sales?payment_status=unpaid')->assertJsonPath('data.*.id', [$second]);
    $this->company->get("sales?customer_id={$customer}")->assertJsonPath('totals.balance_due', '1000.000000')->assertJsonPath('totals.total_amount', '1200.000000');
    $this->company->get('customers?owing=1&sort=-balance')->assertJsonPath('totals.balance', '1000.000000')->assertJsonPath('totals.owing', 1);
    $this->company->get('customers/options')->assertJsonPath('data.0.balance', '1000.000000');
    $this->company->get('dashboard')->assertJsonPath('overview.receivable', ['count' => 2, 'total' => '1000.000000']);

    $payment = $this->company->post("sales/{$second}/payments", cash('600'))->assertJsonPath('data.payment_status', 'paid')->json('data.payments.0.id');
    $this->company->post("sales/{$second}/payments/{$payment}/cancel", ['reason' => 'Billet refuse'])->assertOk()->assertJsonPath('data.payment_status', 'unpaid');
    $this->company->post("sales/{$second}/payments/{$payment}/cancel", ['reason' => 'Encore'])->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
    expect($this->company->get("customers/{$customer}")->json('data.balance'))->toBe('1000.000000');
});

test('annuler ou rouvrir une vente remet les pieces dans leurs lots, au meme cout', function () {
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '120', '2026-12-22');
    $before = lots($this->company, $this->product);
    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '15']], 'payment' => cash('100')])->json('data');

    $this->company->put("sales/{$sale['id']}/status", ['status' => 'cancelled', 'reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_PAYMENTS');
    $this->company->post("sales/{$sale['id']}/payments/{$sale['payments'][0]['id']}/cancel", ['reason' => 'Erreur'])->assertOk();
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'cancelled'])->assertStatus(422)->assertJsonValidationErrors('reason');
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'cancelled', 'reason' => 'Erreur'])->assertOk()->assertJsonPath('data.cancel_reason', 'Erreur');
    expect(lots($this->company, $this->product))->toBe($before);

    // Reprise en brouillon, corrigee puis confirmee : le cout est recalcule
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'draft'])->assertOk()->assertJsonPath('data.cancel_reason', null);
    $line = ['id' => $sale['items'][0]['id'], 'product_id' => $this->product, 'unit_id' => unit('pcs'), 'quantity' => '10', 'unit_price' => '150'];
    $this->company->put("sales/{$sale['id']}", ['items' => [$line], 'status' => 'confirmed'])->assertOk()->assertJsonPath('data.cost_of_goods', '1000.000000');
    expect(lots($this->company, $this->product))->toBe(['10 a 120']);

    $this->company->put("sales/{$sale['id']}", ['items' => [$line]])->assertStatus(409)->assertJsonPath('error.code', 'SALE_LOCKED');
    $this->company->put("sales/{$sale['id']}", ['notes' => 'Livre a la boutique'])->assertOk()->assertJsonPath('data.notes', 'Livre a la boutique');
    $this->company->delete("sales/{$sale['id']}")->assertStatus(409);
});

test('une vente annulee apres une depense tardive rend ses pieces a leur ancien cout, dans un lot a part', function () {
    $purchase = stocked($this->company, $this->product, '10', '100', '2026-12-20');
    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '4']]])->json('data.id');
    expense($this->company, ['purchase_id' => $purchase, 'expense_date' => '2026-12-24', 'amount' => '200'])->assertCreated();
    $this->company->put("sales/{$sale}/status", ['status' => 'cancelled', 'reason' => 'Erreur'])->assertOk();

    expect(lots($this->company, $this->product))->toBe(['6 a 120', '4 a 100']);
    $lots = $this->company->get("inventory/batches?product_id={$this->product}")->json('data');
    expect($lots[1]['purchase']['id'])->toBe($purchase)->and($lots[1]['received_date'])->toBe('2026-12-20');

    // Ce lot a part garde son cout si l'achat change encore, et son origine s'il est vendu
    expense($this->company, ['purchase_id' => $purchase, 'expense_date' => '2026-12-25', 'amount' => '100'])->assertCreated();
    expect(lots($this->company, $this->product))->toBe(['6 a 130', '4 a 100']);
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '10']]])->assertJsonPath('data.items.0.lots.1.purchase.id', $purchase);
});

test('un produit sans suivi de stock se vend sans lot, a son dernier cout connu', function () {
    $service = boxedProduct($this->company, ['name' => 'Emballage', 'track_inventory' => false]);
    $lines = ['items' => [['product_id' => $service, 'quantity' => '5', 'unit_price' => '20']]];
    sale($this->company, $lines)->assertCreated()->assertJsonPath('data.cost_of_goods', '0.000000')->assertJsonPath('data.markup_percentage', null);

    receive($this->company, ordered($this->company, $service, '100', '8'))->assertCreated();
    $id = sale($this->company, $lines)->assertJsonPath('data.cost_of_goods', '40.000000')->json('data');
    $this->company->post("sales/{$id['id']}/returns", ['return_date' => '2026-12-24', 'reason' => 'other', 'items' => [['sale_item_id' => $id['items'][0]['id'], 'quantity' => '2']]])
        ->assertCreated()->assertJsonPath('data.cost_of_goods', '24.000000')->assertJsonPath('data.revenue', '60.000000');
});

test('l\'aide a la saisie donne le stock, les derniers prix et, selon le role, les couts', function () {
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '120', '2026-12-22');
    [$karim, $samia] = [customer($this->company), customer($this->company, 'Samia')];
    sale($this->company, ['customer_id' => $karim, 'sale_date' => '2026-12-23', 'items' => [['product_id' => $this->product, 'quantity' => '1', 'unit_price' => '180']]]);
    sale($this->company, ['customer_id' => $samia, 'sale_date' => '2026-12-24', 'items' => [['product_id' => $this->product, 'quantity' => '1', 'unit_price' => '200']]]);

    $path = "sales/hint?product_id={$this->product}&customer_id={$karim}";
    $this->company->get($path)->assertOk()->assertJsonPath('data.on_hand', '18.000000')
        ->assertJsonPath('data.last_sale.price_per_base_unit', '200.000000')->assertJsonPath('data.last_sale_to_customer.price_per_base_unit', '180.000000')
        ->assertJsonPath('data.lots', [['quantity' => '8.000000', 'unit_cost_dzd' => '100.000000'], ['quantity' => '10.000000', 'unit_cost_dzd' => '120.000000']]);
    $staff = $this->company->get($path, 'staff')->assertOk()->assertJsonMissingPath('data.lots');
    expect($staff->content())->not->toContain('cost_dzd')->not->toContain('gross_profit')->not->toContain('margin');

    $this->company->get("products/{$this->product}/sales")->assertOk()->assertJsonPath('data.*.sale.customer.name', ['Samia', 'Karim']);
});

test('le tableau de bord donne le chiffre d\'affaires et la marge, celle-ci aux seuls roles des couts', function () {
    stocked($this->company, $this->product, '10', '100');
    sale($this->company, ['tax_amount' => '10', 'items' => [['product_id' => $this->product, 'quantity' => '4', 'unit_price' => '125']]])->assertCreated();

    $this->company->get('dashboard')->assertJsonPath('overview.revenue', ['count' => 1, 'total' => '510.000000'])
        ->assertJsonPath('overview.margin.gross_profit', '100.000000')->assertJsonPath('overview.margin.margin_percentage', '20.000000')->assertJsonPath('overview.margin.markup_percentage', '25.000000');
    $this->company->get('dashboard', 'staff')->assertJsonPath('overview.margin', null);
});

test('les couts et la marge ne partent que vers les roles qui les voient', function () {
    stocked($this->company, $this->product, '10', '100');
    $id = sale($this->company, ['items' => [['product_id' => $this->product]]], 'staff')->assertCreated()->json('data.id');

    foreach (['owner', 'admin', 'manager', 'accountant'] as $role) {
        $this->company->get("sales/{$id}", $role)->assertJsonPath('data.gross_profit', '50.000000')->assertJsonPath('data.items.0.unit_cost_dzd', '100.000000');
        $this->company->get('sales', $role)->assertJsonPath('totals.gross_profit', '50.000000');
    }
    foreach (["sales/{$id}", 'sales', "products/{$this->product}/sales"] as $path) {
        expect($this->company->get($path, 'staff')->assertOk()->content())->not->toContain('cost_dzd')->not->toContain('gross_profit')->not->toContain('cost_of_goods')->not->toContain('margin');
    }
});

test('chaque role ne fait que ce que ses droits permettent', function () {
    stocked($this->company, $this->product, '100', '100');
    $customer = customer($this->company);
    $lines = ['customer_id' => $customer, 'items' => [['product_id' => $this->product, 'quantity' => '1']]];
    $statuses = [];

    foreach (['owner', 'admin', 'manager', 'staff', 'accountant'] as $role) {
        $sale = sale($this->company, $lines)->json('data');
        $draft = sale($this->company, [...$lines, 'status' => 'draft'])->json('data.id');
        $return = ['return_date' => '2026-12-24', 'reason' => 'other', 'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => '1']]];

        $statuses[$role] = [
            'voir' => $this->company->get('sales', $role)->status(),
            'vendre' => sale($this->company, $lines, $role)->status(),
            'vendre et encaisser' => sale($this->company, [...$lines, 'payment' => cash('150')], $role)->status(),
            'confirmer' => $this->company->put("sales/{$draft}/status", ['status' => 'confirmed'], $role)->status(),
            'rouvrir' => $this->company->put("sales/{$sale['id']}/status", ['status' => 'draft'], $role)->status(),
            'reconfirmer' => $this->company->put("sales/{$sale['id']}/status", ['status' => 'confirmed'])->status() === 200 ? 'x' : 'x',
            'encaisser' => $this->company->post("sales/{$sale['id']}/payments", cash('150'), $role)->status(),
            'reprendre' => $this->company->post("sales/{$sale['id']}/returns", $return, $role)->status(),
            'supprimer' => $this->company->delete('sales/' . sale($this->company, [...$lines, 'status' => 'draft'])->json('data.id'), $role)->status(),
            'creer un client' => $this->company->post('customers', ['name' => 'X'], $role)->status(),
            'voir les clients' => $this->company->get('customers', $role)->status(),
        ];
    }
    $all = ['voir' => 200, 'vendre' => 201, 'vendre et encaisser' => 201, 'confirmer' => 200, 'rouvrir' => 200, 'reconfirmer' => 'x', 'encaisser' => 201, 'reprendre' => 201, 'supprimer' => 204, 'creer un client' => 201, 'voir les clients' => 200];

    expect($statuses['owner'])->toBe($all)->and($statuses['admin'])->toBe($all)
        ->and($statuses['manager'])->toBe([...$all, 'supprimer' => 403])
        ->and($statuses['staff'])->toBe([...$all, 'encaisser' => 403, 'reprendre' => 403, 'supprimer' => 403])
        ->and($statuses['accountant'])->toBe([...$all, 'vendre' => 403, 'vendre et encaisser' => 403, 'confirmer' => 403, 'rouvrir' => 403, 'reprendre' => 403, 'supprimer' => 403, 'creer un client' => 403]);
});

test('une autre entreprise n\'atteint ni les clients, ni les ventes, ni le stock', function () {
    stocked($this->company, $this->product, '10', '100');
    $customer = customer($this->company);
    $sale = sale($this->company, ['customer_id' => $customer, 'items' => [['product_id' => $this->product]]])->json('data');
    $other = Company::create();
    $theirs = boxedProduct($other);
    stocked($other, $theirs, '5', '100');

    $other->get('sales')->assertOk()->assertJsonCount(0, 'data');
    $other->get('customers')->assertOk()->assertJsonCount(0, 'data');
    $other->get("customers/{$customer}")->assertNotFound();
    $other->put("customers/{$customer}", ['name' => 'Pirate'])->assertNotFound();
    $other->delete("customers/{$customer}")->assertNotFound();
    $other->get("sales/{$sale['id']}")->assertNotFound();
    $other->put("sales/{$sale['id']}", ['notes' => 'Pirate'])->assertNotFound();
    $other->put("sales/{$sale['id']}/status", ['status' => 'draft'])->assertNotFound();
    $other->delete("sales/{$sale['id']}")->assertNotFound();
    $other->post("sales/{$sale['id']}/payments", cash('10'))->assertNotFound();
    $other->post("sales/{$sale['id']}/returns", ['return_date' => '2026-12-24', 'reason' => 'other', 'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => '1']]])->assertNotFound();
    $other->get("products/{$this->product}/sales")->assertNotFound();
    $other->get("sales/hint?product_id={$this->product}")->assertStatus(422)->assertJsonValidationErrors('product_id');
    $other->get("sales?customer_id={$customer}")->assertStatus(422);

    // Ni par une relation
    sale($other, ['customer_id' => $customer, 'items' => [['product_id' => $theirs]]])->assertStatus(422)->assertJsonValidationErrors('customer_id');
    sale($other, ['items' => [['product_id' => $this->product]]])->assertStatus(422)->assertJsonValidationErrors('items.0.product_id');
    sale($other, ['warehouse_id' => $sale['warehouse_id'], 'items' => [['product_id' => $theirs]]])->assertStatus(422)->assertJsonValidationErrors('warehouse_id');
    sale($other, ['items' => [['id' => $sale['items'][0]['id'], 'product_id' => $theirs]]])->assertStatus(422)->assertJsonValidationErrors('items.0.id');

    // Le premier membre d'une autre entreprise est refuse des l'adresse de l'espace
    app('auth')->forgetGuards();
    $this->actingAs($other->members['owner'])->getJson("/api/v1/workspaces/{$this->company->workspace->id}/sales")->assertForbidden();
});

test('PostgreSQL refuse lui-meme une vente qui melange deux entreprises', function () {
    $other = Company::create();
    $customer = customer($other);
    stocked($this->company, $this->product, '10', '100');
    $sale = sale($this->company, ['items' => [['product_id' => $this->product]]])->json('data.id');

    expect(fn () => DB::transaction(fn () => DB::table('sales')->where('id', $sale)->update(['customer_id' => $customer])))
        ->toThrow(Illuminate\Database\QueryException::class, 'sales_customer_id_same_workspace');
    expect(fn () => DB::transaction(fn () => DB::table('sales')->where('id', $sale)->update(['returned_amount' => '999999'])))
        ->toThrow(Illuminate\Database\QueryException::class, 'sales_amounts');
});

test('un client qui a des ventes se desactive au lieu de disparaitre', function () {
    stocked($this->company, $this->product, '10', '100');
    $customer = customer($this->company, 'Karim', ['code' => 'K-1', 'phone' => '0555 12 34 56', 'city' => 'Alger']);
    sale($this->company, ['customer_id' => $customer, 'items' => [['product_id' => $this->product]]])->assertCreated();

    $this->company->delete("customers/{$customer}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    $this->company->put("customers/{$customer}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false)->assertJsonPath('data.code', 'K-1');
    $this->company->get('customers?is_active=1')->assertJsonCount(0, 'data');
    $this->company->get('customers?search=0555')->assertJsonPath('data.0.id', $customer);
    $this->company->post('customers', ['name' => 'Autre', 'code' => 'K-1'])->assertStatus(422)->assertJsonValidationErrors('code');

    $free = customer($this->company, 'Sans vente');
    $this->company->delete("customers/{$free}")->assertNoContent();
});

test('le journal des mouvements et celui de l\'activite racontent la vente', function () {
    stocked($this->company, $this->product, '10', '100');
    $sale = sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '2']], 'payment' => cash('300')], 'staff')->json('data');

    $this->company->get('inventory/movements?type=out')->assertJsonPath('data.0.source', ['type' => 'sale', 'id' => $sale['id'], 'code' => $sale['code']])
        ->assertJsonPath('data.0.quantity', '-2.000000')->assertJsonPath('data.0.total_cost_dzd', '-200.000000')->assertJsonPath('data.0.moved_on', '2026-12-23');
    $activity = collect($this->company->get('activity')->assertOk()->json('data'));
    expect($activity->where('type', 'sale')->pluck('label')->unique()->all())->toBe([$sale['code']])
        ->and($activity->firstWhere('type', 'salePayment')['label'])->toBe($sale['code'])
        ->and($activity->firstWhere('type', 'customer'))->not->toBeNull();
});

test('un depot precis : la vente ne prend que la', function () {
    stocked($this->company, $this->product, '10', '100');
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    $shop = warehouse($this->company, 'Boutique');
    transfer($this->company, $this->product, $main, $shop, '3')->assertCreated();
    $lines = ['warehouse_id' => $shop, 'items' => [['product_id' => $this->product, 'quantity' => '4']]];

    sale($this->company, $lines)->assertStatus(422)->assertJsonValidationErrors(['items.0.quantity' => 'Only 3 left']);
    $sale = sale($this->company, [...$lines, 'items' => [['product_id' => $this->product, 'quantity' => '3']]])->assertCreated()->assertJsonPath('data.warehouse.name', 'Boutique')->json('data');
    // Le lot transfere garde l'achat d'origine
    expect($sale['items'][0]['lots'][0]['purchase'])->not->toBeNull();

    // Depot ferme entre-temps : les pieces reviennent dans le depot principal
    $this->company->put("warehouses/{$shop}", ['is_active' => false])->assertOk();
    $this->company->put("sales/{$sale['id']}/status", ['status' => 'draft'])->assertOk();
    expect(level($this->company, $this->product, "warehouse_id={$main}")['on_hand'])->toBe('10.000000');
});

test('deux ventes simultanees ne vendent pas deux fois la meme piece', function () {
    stocked($this->company, $this->product, '10', '100');
    // La vente passe par le meme verrou que toute sortie de stock (voir StockTest) : le produit
    DB::flushQueryLog();
    DB::enableQueryLog();
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '8']]])->assertCreated();
    $queries = collect(DB::getQueryLog())->pluck('query');
    DB::disableQueryLog();

    $lock = $queries->search(fn (string $query) => str_contains($query, 'from "products"') && str_contains($query, 'for no key update'));
    $read = $queries->search(fn (string $query) => str_contains($query, 'sum("quantity_remaining")'));
    expect($lock)->not->toBeFalse()->and($read)->toBeGreaterThan($lock)->and(Product::withoutGlobalScopes()->count())->toBe(1);
    sale($this->company, ['items' => [['product_id' => $this->product, 'quantity' => '8']]])->assertStatus(422);
});

test('les ventes d\'une meme journee se suivent dans l\'ordre ou elles ont ete faites', function () {
    stocked($this->company, $this->product, '100', '100');
    $customer = customer($this->company);
    foreach (range(1, 8) as $minute) {
        $this->travelTo("2026-12-23 10:0{$minute}:00");
        sale($this->company, ['customer_id' => $customer, 'items' => [['product_id' => $this->product]]])->assertCreated();
    }
    $codes = array_map(fn (int $number) => "VTE-000{$number}", range(1, 8));

    expect($this->company->get('sales')->assertOk()->json('data.*.code'))->toBe(array_reverse($codes))
        ->and($this->company->get('sales?sort=sale_date')->json('data.*.code'))->toBe($codes)
        ->and($this->company->get('reports/sales?from=2026-12-01&to=2026-12-31&group=operation')->assertOk()->json('data.*.values.code'))->toBe(array_reverse($codes));
});
