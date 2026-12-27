<?php

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->product = boxedProduct($this->company);
    $this->useAverageCost = fn () => $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertOk();
    $this->lateExpense = fn (string $purchase, string $amount) => $this->company->post('expenses', [
        'purchase_id' => $purchase, 'expense_category_id' => category('transport-shipping'), 'expense_date' => '2026-12-24', 'currency_id' => currency('DZD'), 'amount' => $amount,
    ])->assertCreated();
});

afterEach(fn () => expectBalancedStock());

test('FIFO : une sortie traverse les lots, chacun a son cout', function () {
    stocked($this->company, $this->product, '10', '150', '2026-12-22');
    stocked($this->company, $this->product, '10', '100', '2026-12-20'); // recu plus tot, saisi plus tard

    adjust($this->company, $this->product, ['quantity' => '15'])->assertCreated()
        ->assertJsonPath('data.quantity', '-15.000000')->assertJsonPath('data.total_cost_dzd', '-1750.000000');

    expect(lots($this->company, $this->product))->toBe(['5 a 150'])
        ->and(level($this->company, $this->product))->on_hand->toBe('5.000000')->value_dzd->toBe('750.000000');
});

test('FIFO : une depense tardive ne change que le cout des pieces restantes', function () {
    $sold = stocked($this->company, $this->product, '10', '100', '2026-12-20');
    $open = stocked($this->company, $this->product, '10', '150', '2026-12-22');
    $exit = adjust($this->company, $this->product, ['quantity' => '15'])->json('data.id');

    ($this->lateExpense)($sold, '500'); // tout est sorti : rien a corriger en stock
    expect(lots($this->company, $this->product))->toBe(['5 a 150']);

    ($this->lateExpense)($open, '100'); // 10 DZD de plus par piece
    expect(lots($this->company, $this->product))->toBe(['5 a 160'])
        ->and($this->company->get("inventory/adjustments/{$exit}")->json('data.total_cost_dzd'))->toBe('-1750.000000');

    $this->company->get('inventory/movements?type=revaluation')->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.total_cost_dzd', '50.000000')->assertJsonPath('data.0.quantity', '0.000000')->assertJsonPath('data.0.quantity_after', '5.000000');
    // Le journal des mouvements explique la valeur actuelle au centime
    expect(sumOf($this->company->get('inventory/movements')->json('data'), 'total_cost_dzd'))->toBe('800.000000');
});

test('cout moyen : chaque piece vaut la moyenne, y compris apres une depense tardive', function () {
    ($this->useAverageCost)();
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    $second = stocked($this->company, $this->product, '10', '150', '2026-12-22');
    expect(lots($this->company, $this->product))->toBe(['10 a 125', '10 a 125']);

    adjust($this->company, $this->product, ['quantity' => '15'])->assertJsonPath('data.total_cost_dzd', '-1875.000000');
    ($this->lateExpense)($second, '100');

    // Connue des le depart, la depense aurait porte la moyenne a 130 : les 5 restantes doivent valoir autant
    expect(lots($this->company, $this->product))->toBe(['5 a 130'])
        ->and(level($this->company, $this->product)['value_dzd'])->toBe('650.000000');
});

test('cout moyen : un transfert apres une sortie garde le bon cout', function () {
    ($this->useAverageCost)();
    $first = stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '150', '2026-12-22');
    adjust($this->company, $this->product, ['quantity' => '8'])->assertCreated();
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    transfer($this->company, $this->product, $main, warehouse($this->company), '2')->assertCreated();

    ($this->lateExpense)($first, '100');
    expect(array_unique(array_map(fn ($lot) => explode(' a ', $lot)[1], lots($this->company, $this->product))))->toBe(['130'])
        ->and(level($this->company, $this->product))->on_hand->toBe('12.000000')->value_dzd->toBe('1560.000000');

    // Tout sort : il ne reste ni piece, ni cout
    transfer($this->company, $this->product, $main, warehouse($this->company, 'Depot 3'), '10')->assertCreated();
    foreach (level($this->company, $this->product)['places'] as $place) {
        adjust($this->company, $this->product, ['warehouse_id' => $place['warehouse']['id'], 'quantity' => $place['on_hand']])->assertCreated();
    }
    expect(level($this->company, $this->product))->on_hand->toBe('0')->value_dzd->toBe('0.000000')
        ->and(DB::table('inventory_batches')->where('carried_quantity', '>', 0)->count())->toBe(0);
});

test('le stock ne peut pas devenir negatif', function () {
    stocked($this->company, $this->product, '10', '100');

    adjust($this->company, $this->product, ['quantity' => '11'])->assertStatus(409)
        ->assertJsonPath('error.code', 'INSUFFICIENT_STOCK')->assertJsonPath('error.available', '10.000000');
    // Ni pour une variante qui n'a pas de stock, ni dans un depot vide
    adjust($this->company, $this->product, ['quantity' => '1', 'warehouse_id' => warehouse($this->company)])->assertStatus(409);
    expect(level($this->company, $this->product)['on_hand'])->toBe('10.000000')
        ->and(DB::table('stock_movements')->count())->toBe(1)
        ->and(DB::table('inventory_adjustments')->count())->toBe(0);

    // Dernier rempart, quel que soit le code qui ecrit
    expect(fn () => DB::transaction(fn () => DB::table('inventory_batches')->update(['quantity_remaining' => -1])))->toThrow(QueryException::class, 'inventory_batches_quantities');
});

test('deux sorties simultanees se suivent au lieu de depasser le stock', function () {
    // Deux vraies connexions : les donnees doivent etre enregistrees, donc hors de la transaction du test
    config(['database.connections.first' => config('database.connections.pgsql'), 'database.connections.second' => config('database.connections.pgsql')]);
    $usual = DB::getDefaultConnection();
    DB::setDefaultConnection('first');
    app('auth')->forgetGuards(); // la personne du test n'existe pas sur cette connexion
    $company = Company::create();

    try {
        $product = boxedProduct($company);
        stocked($company, $product, '10', '100');
        $take = fn () => adjust($company, $product, ['quantity' => '8']);

        DB::connection('first')->beginTransaction();
        $take()->assertCreated(); // premiere sortie, pas encore validee

        DB::setDefaultConnection('second');
        DB::statement("SET lock_timeout = '300ms'");
        // Le produit lui-meme est retenu : la regle vaut pour toute sortie, pas seulement pour les corrections
        expect(DB::table('products')->where('id', $product)->lock('for no key update skip locked')->pluck('id')->all())->toBe([]);
        $take()->assertStatus(500); // la seconde attend la premiere, et n'a donc rien pu lire de perime
        expect(DB::table('inventory_adjustments')->where('workspace_id', $company->workspace->id)->count())->toBe(0);

        DB::connection('first')->commit();
        $take()->assertStatus(409)->assertJsonPath('error.code', 'INSUFFICIENT_STOCK')->assertJsonPath('error.available', '2.000000');
    } finally {
        while (DB::connection('first')->transactionLevel() > 0) {
            DB::connection('first')->rollBack();
        }
        DB::setDefaultConnection('first');
        forget($company);
        DB::purge('first');
        DB::purge('second');
        DB::setDefaultConnection($usual);
    }
});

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

test('le stock de depart entre avec son cout, puis sert de reference', function () {
    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'opening', 'quantity' => '2', 'unit_id' => unit('ctn')])
        ->assertStatus(422)->assertJsonValidationErrors('unit_cost'); // aucun cout connu : on ne l'invente pas
    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'opening', 'quantity' => '2', 'unit_id' => unit('ctn'), 'unit_cost' => '75.5', 'adjustment_date' => '2026-12-02'])
        ->assertCreated()->assertJsonPath('data.quantity', '80.000000')->assertJsonPath('data.total_cost_dzd', '6040.000000');

    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'found', 'quantity' => '1'])->assertCreated()->assertJsonPath('data.total_cost_dzd', '75.500000');
    adjust($this->company, $this->product, ['type' => 'increase', 'reason' => 'damaged', 'quantity' => '1'])->assertStatus(422)->assertJsonValidationErrors('reason');
    adjust($this->company, $this->product, ['quantity' => '1', 'unit_cost' => '5'])->assertStatus(422)->assertJsonValidationErrors('unit_cost');
    adjust($this->company, $this->product, ['quantity' => '0.5'])->assertStatus(422)->assertJsonValidationErrors('quantity');
    adjust($this->company, $this->product, ['quantity' => '1', 'unit_id' => unit('kg')])->assertStatus(422)->assertJsonValidationErrors('quantity');
    adjust($this->company, $this->product, ['quantity' => '1', 'adjustment_date' => '2099-01-01'])->assertStatus(422)->assertJsonValidationErrors('adjustment_date');
});

test('un comptage ramene le stock a ce qui a ete compte', function () {
    stocked($this->company, $this->product, '10', '100');
    $count = fn (string $counted) => adjust($this->company, $this->product, ['type' => 'correction', 'reason' => 'count_correction', 'counted_quantity' => $counted]);

    $count('7')->assertCreated()->assertJsonPath('data.quantity', '-3.000000')->assertJsonPath('data.counted_quantity', '7.000000');
    $count('7')->assertStatus(422)->assertJsonValidationErrors('counted_quantity');
    $count('9')->assertCreated()->assertJsonPath('data.quantity', '2.000000')->assertJsonPath('data.total_cost_dzd', '200.000000');
    $count('0')->assertCreated();
    expect(level($this->company, $this->product))->on_hand->toBe('0')->state->toBe('out');

    adjust($this->company, $this->product, ['type' => 'correction', 'reason' => 'count_correction', 'quantity' => '7'])->assertStatus(422)->assertJsonValidationErrors(['quantity', 'counted_quantity']);
});

test('un transfert deplace les pieces avec leur date et leur cout', function () {
    stocked($this->company, $this->product, '10', '100', '2026-12-20');
    stocked($this->company, $this->product, '10', '150', '2026-12-22');
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    $shop = warehouse($this->company, 'Boutique');

    transfer($this->company, $this->product, $main, $shop, '12')->assertCreated()->assertJsonPath('data.status', 'received')->assertJsonPath('data.items.0.quantity', '12.000000');
    expect(level($this->company, $this->product, "warehouse_id={$shop}"))->on_hand->toBe('12.000000')->value_dzd->toBe('1300.000000')
        ->and(level($this->company, $this->product, "warehouse_id={$main}"))->on_hand->toBe('8.000000')->value_dzd->toBe('1200.000000')
        ->and(level($this->company, $this->product))->value_dzd->toBe('2500.000000');

    transfer($this->company, $this->product, $main, $shop, '9')->assertStatus(422)->assertJsonValidationErrors('items.0.quantity');
    transfer($this->company, $this->product, $main, $main, '1')->assertStatus(422)->assertJsonValidationErrors('to_warehouse_id');
});

test('en route, la marchandise appartient a l\'entreprise mais n\'est disponible nulle part', function () {
    $purchase = stocked($this->company, $this->product, '10', '100');
    $main = level($this->company, $this->product)['places'][0]['warehouse']['id'];
    $shop = warehouse($this->company, 'Boutique');
    $send = fn () => transfer($this->company, $this->product, $main, $shop, '6', ['in_transit' => true, 'expected_date' => '2026-12-30'])->assertCreated()->assertJsonPath('data.status', 'in_transit')->json('data.id');

    $first = $send();
    expect(level($this->company, $this->product))->on_hand->toBe('4.000000')->in_transit->toBe('6.000000')->value_dzd->toBe('1000.000000');
    adjust($this->company, $this->product, ['quantity' => '1', 'warehouse_id' => $shop])->assertStatus(409);
    $this->company->get('inventory/valuation')->assertJsonPath('data.total_dzd', '1000.000000')->assertJsonPath('data.in_transit_dzd', '600.000000');

    ($this->lateExpense)($purchase, '100'); // les pieces en route suivent leur cout
    expect(level($this->company, $this->product)['value_dzd'])->toBe('1100.000000');

    $this->company->put("inventory/transfers/{$first}/cancel", [])->assertOk()->assertJsonPath('data.status', 'cancelled');
    expect(level($this->company, $this->product))->on_hand->toBe('10.000000')->in_transit->toBe('0');

    $second = $send();
    $this->company->put("inventory/transfers/{$second}/receive", [])->assertStatus(422)->assertJsonValidationErrors('received_date');
    $this->company->put("inventory/transfers/{$second}/receive", ['received_date' => '2026-12-23'])->assertOk()->assertJsonPath('data.received_date', '2026-12-23');
    $this->company->put("inventory/transfers/{$second}/cancel", [])->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');
    expect(level($this->company, $this->product, "warehouse_id={$shop}")['on_hand'])->toBe('6.000000');
});

test('chaque variante a son propre stock', function () {
    $product = boxedProduct($this->company, ['name' => 'Coque', 'variants' => [['name' => 'Noir'], ['name' => 'Bleu']]]);
    [$black, $blue] = array_column($this->company->get("products/{$product}")->json('data.variants'), 'id');
    stocked($this->company, $product, '10', '100', data: ['variant_id' => $black]);

    adjust($this->company, $product, ['quantity' => '1', 'variant_id' => $blue])->assertStatus(409);
    adjust($this->company, $product, ['quantity' => '1'])->assertStatus(409); // sans variante : ce n'est pas la meme chose
    adjust($this->company, $product, ['quantity' => '1', 'variant_id' => $black])->assertCreated();
    adjust($this->company, $this->product, ['quantity' => '1', 'variant_id' => $black])->assertStatus(422)->assertJsonValidationErrors('variant_id');

    // Une variante en stock ne disparait pas du produit
    $this->company->put("products/{$product}", ['variants' => [['id' => $blue, 'name' => 'Bleu']]])->assertStatus(422)->assertJsonValidationErrors('variants');
    $this->company->put("products/{$product}", ['variants' => [['id' => $black, 'name' => 'Noir']]])->assertOk();
});

test('la methode de cout et le suivi ne changent que sans stock', function () {
    stocked($this->company, $this->product, '10', '100');
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertStatus(422)->assertJsonValidationErrors('costing_method');
    $this->company->put("products/{$this->product}", ['track_inventory' => false])->assertStatus(422)->assertJsonValidationErrors('track_inventory');
    $this->company->put("products/{$this->product}", ['costing_method' => 'FIFO', 'name' => 'Montre or'])->assertOk();

    adjust($this->company, $this->product, ['quantity' => '10'])->assertCreated();
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'], 'staff')->assertForbidden(); // sans acces aux couts
    $this->company->put("products/{$this->product}", ['min_stock_level' => '5'], 'staff')->assertOk();
    $this->company->put("products/{$this->product}", ['costing_method' => 'WAC'])->assertOk()->assertJsonPath('data.costing_method', 'WAC');
});

test('un produit archive se vide, et n\'alerte plus', function () {
    stocked($this->company, $this->product, '10', '100');
    $this->company->put("products/{$this->product}", ['min_stock_level' => '50', 'is_active' => false])->assertOk();
    expect(level($this->company, $this->product)['state'])->toBe('ok');
    $this->company->get('inventory/low-stock')->assertJsonCount(0, 'data');

    adjust($this->company, $this->product, ['quantity' => '10'])->assertCreated();
    $this->company->get('inventory/stock')->assertJsonCount(0, 'data');
});

test('les alertes et la valeur du stock viennent des lots', function () {
    $lamp = boxedProduct($this->company, ['name' => 'Lampe', 'min_stock_level' => '20', 'category_id' => $this->company->post('categories', ['name' => 'Maison'])->json('data.id')]);
    $empty = boxedProduct($this->company, ['name' => 'Radio', 'min_stock_level' => '5']);
    stocked($this->company, $this->product, '10', '100');
    stocked($this->company, $lamp, '20', '33.333333');

    $this->company->get('inventory/low-stock', 'staff')->assertOk()->assertJsonPath('data.*.product.name', ['Radio', 'Lampe'])->assertJsonPath('data.*.state', ['out', 'low']);
    $this->company->get('inventory/stock?state=low')->assertJsonCount(2, 'data')->assertJsonPath('totals.low', 2)->assertJsonPath('totals.in_stock', 1);
    $this->company->get('inventory/stock?state=out')->assertJsonPath('data.*.product.id', [$empty]);
    $this->company->get('inventory/stock?search=lamp&sort=-stock_value')->assertJsonPath('data.*.product.id', [$lamp]);

    $valuation = $this->company->get('inventory/valuation')->assertOk()->json('data');
    expect($valuation)->total_dzd->toBe('1666.666660')->products->toBe(2)
        ->and(sumOf($valuation['by_category'], 'value_dzd'))->toBe('1666.666660')
        ->and(sumOf($valuation['by_warehouse'], 'value_dzd'))->toBe('1666.666660');

    $this->company->get('dashboard')->assertJsonPath('stock.low', 2)->assertJsonPath('stock.value', '1666.666660');
    $this->company->get('dashboard', 'staff')->assertJsonPath('stock.low', 2)->assertJsonPath('stock.value', null);
});

test('les couts ne partent jamais vers un role qui ne les voit pas', function () {
    $purchase = stocked($this->company, $this->product, '10', '123.45');
    adjust($this->company, $this->product, ['quantity' => '1'])->assertCreated();
    ($this->lateExpense)($purchase, '90');

    foreach (['inventory/stock', "inventory/stock/{$this->product}", 'inventory/batches', 'inventory/movements', 'inventory/adjustments', 'inventory/low-stock', "purchases/{$purchase}/receptions"] as $path) {
        $body = $this->company->get($path, 'staff')->assertOk()->getContent();
        expect($body)->not->toContain('123.45')->not->toContain('_dzd', $path)->not->toContain('revaluation');
    }
    $this->company->get('inventory/valuation', 'staff')->assertForbidden();
    expect($this->company->get('inventory/stock', 'accountant')->json('data.0'))->toHaveKey('value_dzd');
});

test('un mouvement ne se modifie ni ne s\'efface', function (string $statement) {
    stocked($this->company, $this->product, '10', '100');
    expect(fn () => DB::transaction(fn () => DB::statement($statement)))->toThrow(QueryException::class);
})->with(['UPDATE stock_movements SET quantity = 5', 'DELETE FROM stock_movements', 'TRUNCATE stock_movements']);
