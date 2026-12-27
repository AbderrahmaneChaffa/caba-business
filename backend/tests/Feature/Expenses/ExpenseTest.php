<?php

use App\Models\Expense;
use App\Models\ExpenseAllocation;
use Brick\Math\BigDecimal;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/../Catalog/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'manager', 'staff', 'accountant');
    $this->trip = $this->company->post('trips', ['name' => 'Istanbul', 'destination_country' => 'TR', 'currency_id' => currency('EUR'), 'budget_amount' => '200000'])
        ->assertCreated()->json('data.id');
});

/** Depense de 100 000 DZD ; chaque test ne precise que ce qui l'interesse. */
function expense(Company $company, array $data = [], string $as = 'owner')
{
    return $company->post('expenses', [
        'expense_category_id' => $data['expense_category_id'] ?? category('travel-accommodation'),
        'expense_date' => '2026-12-21', 'currency_id' => currency('DZD'), 'amount' => '100000', ...$data,
    ], $as);
}

function category(string $slug): string
{
    return DB::table('expense_categories')->whereNull('workspace_id')->where('slug', $slug)->value('id');
}

/** Ligne d'un seul produit a la piece. */
function line(Company $company, string $name, string $quantity, string $price, array $product = []): array
{
    return ['product_id' => boxedProduct($company, ['name' => $name, ...$product]), 'unit_id' => unit('pcs'), 'quantity' => $quantity, 'unit_price' => $price];
}

/** Montants repartis, par produit. */
function parts(array $expense): array
{
    return array_combine(array_column(array_column($expense['allocations'], 'product'), 'name'), array_column($expense['allocations'], 'amount_dzd'));
}

test('scenario de reference : 485 EUR de depenses sur 400 montres, 303,125 DZD par piece', function () {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();

    foreach (['200', '150', '135'] as $amount) {
        expense($this->company, ['trip_id' => $this->trip, 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'amount' => $amount])
            ->assertCreated()->assertJsonPath('data.status', 'approved')->assertJsonPath('data.allocation_issue', null);
    }

    expect((string) ExpenseAllocation::withoutGlobalScopes()->sum('allocated_amount'))->toBe('121250.000000');
    $this->company->get("trips/{$this->trip}/summary")->assertOk()
        ->assertJsonPath('data.purchases.total_dzd', '25000.000000')
        ->assertJsonPath('data.expenses.count', 3)
        ->assertJsonPath('data.expenses.total_dzd', '121250.000000')
        ->assertJsonPath('data.spent_dzd', '146250.000000')
        ->assertJsonPath('data.remaining_dzd', '53750.000000')
        ->assertJsonPath('data.used_percent', '73.12');
});

test('chaque methode partage selon sa propre base', function (string $method, array $expected) {
    purchase($this->company, ['trip_id' => $this->trip, 'currency_id' => currency('DZD'), 'items' => [
        line($this->company, 'Lourd', '10', '300', ['weight' => '9', 'volume' => '1']),
        line($this->company, 'Leger', '30', '900', ['weight' => '1', 'volume' => '3']),
    ]])->assertCreated();

    $data = expense($this->company, ['trip_id' => $this->trip, 'allocation_type' => $method])->assertCreated()->json('data');
    expect(parts($data))->toBe($expected)->and(sumOf($data['allocations'], 'amount_dzd'))->toBe($method === 'none' ? '0.000000' : '100000.000000');
})->with([
    'valeur' => ['proportional_value', ['Lourd' => '10000.000000', 'Leger' => '90000.000000']], // 3 000 et 27 000 DZD
    'quantite' => ['proportional_quantity', ['Lourd' => '25000.000000', 'Leger' => '75000.000000']],
    'poids' => ['proportional_weight', ['Lourd' => '75000.000000', 'Leger' => '25000.000000']], // 90 et 30 kg
    'volume' => ['proportional_volume', ['Lourd' => '10000.000000', 'Leger' => '90000.000000']], // 10 et 90 m3
    'aucune' => ['none', []],
]);

test('la somme des parts egale la depense au millionieme pres, sur trente partages qui ne tombent pas juste', function () {
    mt_srand(20261227);
    $items = array_map(fn (int $i) => line($this->company, "Produit {$i}", (string) mt_rand(1, 97), (string) (mt_rand(1, 9999) / 100), ['weight' => (string) (mt_rand(1, 999) / 1000)]), range(1, 7));
    purchase($this->company, ['trip_id' => $this->trip, 'exchange_rate' => '247.13371337', 'items' => $items])->assertCreated();

    for ($i = 0; $i < 30; $i++) {
        $data = expense($this->company, [
            'trip_id' => $this->trip, 'currency_id' => currency('EUR'), 'exchange_rate' => '251.98765432', 'amount' => (string) BigDecimal::ofUnscaledValue(mt_rand(1, 10 ** 10), 6),
            'allocation_type' => ['proportional_value', 'proportional_quantity', 'proportional_weight'][$i % 3],
        ])->assertCreated()->json('data');

        expect(sumOf($data['allocations'], 'amount_dzd'))->toBe($data['amount_dzd'])->and($data['allocations'])->toHaveCount(7)
            ->and(array_filter($data['allocations'], fn (array $part) => BigDecimal::of($part['amount_dzd'])->isNegative()))->toBe([]);
        $this->travel(5)->seconds();
    }
});

test('un poids manquant est refuse en nommant le produit, et rien n est enregistre', function () {
    purchase($this->company, ['trip_id' => $this->trip, 'items' => [
        line($this->company, 'Montre', '1', '5', ['weight' => '0.2']), line($this->company, 'Bracelet', '1', '5'),
    ]])->assertCreated();

    expense($this->company, ['trip_id' => $this->trip, 'allocation_type' => 'proportional_weight'])->assertStatus(422)
        ->assertJsonValidationErrors(['allocation_type' => 'Bracelet'])->assertJsonMissing(['Montre']);
    expense($this->company, ['trip_id' => $this->trip, 'allocation_type' => 'proportional_volume'])->assertJsonValidationErrorFor('allocation_type');
    expect(DB::table('expenses')->count())->toBe(0);

    // Sans choix explicite, la methode habituelle du transport (le poids) cede la place a la valeur
    expense($this->company, ['trip_id' => $this->trip, 'expense_category_id' => category('transport-shipping')])->assertCreated()
        ->assertJsonPath('data.allocation_type', 'proportional_value')->assertJsonPath('data.allocation_issue', null);
});

test('les parts suivent les achats du voyage', function () {
    $first = purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'A', '1', '100')]])->json('data');
    $id = expense($this->company, ['trip_id' => $this->trip])->json('data.id');
    $current = fn () => parts($this->company->get("expenses/{$id}")->assertOk()->json('data'));
    expect($current())->toBe(['A' => '100000.000000']);

    $second = purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'B', '1', '300')]])->json('data');
    expect($current())->toBe(['A' => '25000.000000', 'B' => '75000.000000']);

    // Prix corrige
    $item = $second['items'][0];
    $this->company->put("purchases/{$second['id']}", ['items' => [[
        'id' => $item['id'], 'product_id' => $item['product_id'], 'unit_id' => $item['unit_id'], 'quantity' => '1', 'unit_price' => '100',
    ]]])->assertOk();
    expect($current())->toBe(['A' => '50000.000000', 'B' => '50000.000000']);

    // Achat sorti du voyage, puis achat annule
    $this->company->put("purchases/{$second['id']}", ['trip_id' => null])->assertOk();
    expect($current())->toBe(['A' => '100000.000000']);
    $this->company->put("purchases/{$first['id']}/status", ['status' => 'cancelled', 'reason' => 'Rupture'])->assertOk();
    expect($current())->toBe([]);
    $this->company->get("expenses/{$id}")->assertJsonPath('data.allocation_issue', 'no_purchase')->assertJsonPath('data.amount_dzd', '100000.000000');
});

test('un brouillon d achat ne porte aucune depense avant d etre commande', function () {
    $draft = purchase($this->company, ['trip_id' => $this->trip, 'status' => 'draft'])->json('data.id');
    $id = expense($this->company, ['trip_id' => $this->trip])->assertCreated()->assertJsonPath('data.allocation_issue', 'no_purchase')->json('data.id');
    $this->company->get('expenses?unallocated=1')->assertJsonCount(1, 'data')->assertJsonPath('totals.unallocated_dzd', '100000.000000');

    $this->company->put("purchases/{$draft}/status", ['status' => 'ordered'])->assertOk();
    $this->company->get("expenses/{$id}")->assertJsonPath('data.allocation_issue', null)->assertJsonCount(1, 'data.allocations');
    $this->company->get('expenses?unallocated=1')->assertJsonCount(0, 'data');
});

test('une depense propre a un achat ne pese que sur lui et le suit dans son voyage', function () {
    $purchase = purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'A', '1', '100')]])->json('data');
    purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'B', '1', '100')]])->assertCreated();
    $other = $this->company->post('trips', ['name' => 'Yiwu', 'destination_country' => 'CN', 'currency_id' => currency('EUR')])->json('data.id');

    $data = expense($this->company, ['purchase_id' => $purchase['id']])->assertCreated()->assertJsonPath('data.trip_id', $this->trip)->json('data');
    expect(parts($data))->toBe(['A' => '100000.000000']);

    $this->company->put("purchases/{$purchase['id']}", ['trip_id' => $other])->assertOk();
    $this->company->get("expenses/{$data['id']}")->assertJsonPath('data.trip_id', $other)->assertJsonCount(1, 'data.allocations');
    $this->company->get("trips/{$other}/summary")->assertJsonPath('data.expenses.total_dzd', '100000.000000');
    $this->company->get("trips/{$this->trip}/summary")->assertJsonPath('data.expenses.total_dzd', '0');
    // Un brouillon qui porte une depense ne disparait pas en silence
    $draft = purchase($this->company, ['status' => 'draft'])->json('data.id');
    expense($this->company, ['purchase_id' => $draft])->assertCreated();
    $this->company->delete("purchases/{$draft}")->assertStatus(409);
});

test('un poids enfin renseigne debloque les depenses qui l attendaient', function () {
    $product = boxedProduct($this->company, ['name' => 'Montre', 'weight' => '0.2']);
    purchase($this->company, ['trip_id' => $this->trip, 'items' => [['product_id' => $product]]])->assertCreated();
    $id = expense($this->company, ['trip_id' => $this->trip, 'allocation_type' => 'proportional_weight'])->assertCreated()->json('data.id');

    // Un achat dont un produit n'a pas de poids s'enregistre : la depense, elle, le signale
    $bracelet = line($this->company, 'Bracelet', '40', '1');
    purchase($this->company, ['trip_id' => $this->trip, 'items' => [$bracelet]])->assertCreated();
    $this->company->get("expenses/{$id}")->assertJsonPath('data.allocation_issue', 'missing_weight')->assertJsonCount(0, 'data.allocations');
    $this->company->get("trips/{$this->trip}/summary")->assertJsonPath('data.expenses.unallocated_dzd', '100000.000000');

    $this->company->put("products/{$bracelet['product_id']}", ['weight' => '2'])->assertOk();
    $data = $this->company->get("expenses/{$id}")->assertJsonPath('data.allocation_issue', null)->json('data');
    expect(parts($data))->toBe(['Montre' => '50000.000000', 'Bracelet' => '50000.000000']); // 80 kg chacun
});

test('des parts saisies a la main doivent faire le compte exact', function () {
    $items = purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'A', '1', '100'), line($this->company, 'B', '1', '100')]])->json('data.items');
    $parts = fn (string $a, string $b) => [['purchase_item_id' => $items[0]['id'], 'amount' => $a], ['purchase_item_id' => $items[1]['id'], 'amount' => $b]];
    $manual = fn (array $parts) => expense($this->company, [
        'trip_id' => $this->trip, 'currency_id' => currency('EUR'), 'exchange_rate' => '250', 'amount' => '100', 'allocation_type' => 'manual', 'parts' => $parts,
    ]);

    $manual($parts('70', '29.99'))->assertJsonValidationErrors(['parts' => '100']);
    $manual([])->assertJsonValidationErrorFor('parts');
    $data = $manual($parts('70', '30'))->assertCreated()->json('data');
    expect(parts($data))->toBe(['A' => '17500.000000', 'B' => '7500.000000']);

    // Montant corrige sans revoir les parts : signale, jamais devine
    $this->company->put("expenses/{$data['id']}", ['amount' => '120'])->assertOk()
        ->assertJsonPath('data.allocation_issue', 'manual_outdated')->assertJsonCount(0, 'data.allocations');
    $this->company->put("expenses/{$data['id']}/allocation", ['allocation_type' => 'manual', 'parts' => $parts('0', '120')])->assertOk()
        ->assertJsonPath('data.allocation_issue', null)->assertJsonPath('data.allocations.0.amount_dzd', '0.000000');
    $this->company->put("expenses/{$data['id']}/allocation", ['allocation_type' => 'proportional_quantity'])->assertOk()
        ->assertJsonPath('data.manual_parts', null)->assertJsonPath('data.allocations.0.amount_dzd', '15000.000000');
});

test('l apercu montre le partage sans rien enregistrer', function () {
    purchase($this->company, ['trip_id' => $this->trip, 'items' => [line($this->company, 'A', '1', '100'), line($this->company, 'B', '2', '100')]])->assertCreated();
    $preview = fn (array $data) => $this->company->post('expenses/allocation-preview', ['trip_id' => $this->trip, 'amount' => '100', ...$data])->assertOk();

    $preview(['allocation_type' => 'proportional_value'])->assertJsonPath('data.items.0.amount', '33.333333')->assertJsonPath('data.items.1.amount', '66.666667');
    $preview(['allocation_type' => 'proportional_weight'])->assertJsonPath('data.issue', 'missing_weight')->assertJsonPath('data.products', ['A', 'B'])->assertJsonPath('data.items.0.amount', null);
    $preview(['allocation_type' => 'manual'])->assertJsonPath('data.issue', 'manual_outdated')->assertJsonCount(2, 'data.items');
    expect(DB::table('expenses')->count())->toBe(0)->and(DB::table('expense_allocations')->count())->toBe(0);
});

test('un frais general compte sans peser sur aucun produit', function () {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();
    $id = expense($this->company, ['allocation_type' => 'proportional_value'])->assertCreated()
        ->assertJsonPath('data.allocation_type', 'none')->assertJsonPath('data.allocation_issue', null)->assertJsonCount(0, 'data.allocations')->json('data.id');
    $this->company->put("expenses/{$id}/allocation", ['allocation_type' => 'proportional_value'])->assertJsonValidationErrorFor('allocation_type');

    // Rattachee ensuite au voyage, elle se repartit
    $this->company->put("expenses/{$id}", ['trip_id' => $this->trip])->assertOk()->assertJsonPath('data.allocation_type', 'proportional_value')->assertJsonCount(1, 'data.allocations');
    $this->company->put("expenses/{$id}", ['trip_id' => null])->assertOk()->assertJsonPath('data.allocation_type', 'none')->assertJsonCount(0, 'data.allocations');
});

test('une saisie attend l approbation et ne compte pas avant', function () {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();
    $id = expense($this->company, ['trip_id' => $this->trip], 'staff')->assertCreated()->assertJsonPath('data.status', 'submitted')->assertJsonCount(0, 'data.allocations')->json('data.id');
    $this->company->get("trips/{$this->trip}/summary")->assertJsonPath('data.expenses.total_dzd', '0')->assertJsonPath('data.expenses.pending_dzd', '100000.000000')->assertJsonPath('data.spent_dzd', '25000.000000');

    $this->company->put("expenses/{$id}/reject", [], 'accountant')->assertJsonValidationErrorFor('reason');
    $this->company->put("expenses/{$id}/reject", ['reason' => 'Recu illisible'], 'accountant')->assertOk()->assertJsonPath('data.rejection_reason', 'Recu illisible');
    // Corrigee, elle revient en attente ; approuvee, elle pese sur les produits
    $this->company->put("expenses/{$id}", ['amount' => '90000'], 'staff')->assertOk()->assertJsonPath('data.status', 'submitted')->assertJsonPath('data.rejection_reason', null);
    $this->company->put("expenses/{$id}/approve", [], 'accountant')->assertOk()->assertJsonPath('data.status', 'approved')->assertJsonCount(1, 'data.allocations')
        ->assertJsonPath('data.approved_by', $this->company->members['accountant']->name);
    $this->company->put("expenses/{$id}/approve", [], 'accountant')->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');

    // Un employe ne peut pas gonfler une depense deja approuvee : elle repasse en attente et sort des couts
    $this->company->put("expenses/{$id}", ['amount' => '900000'], 'staff')->assertOk()->assertJsonPath('data.status', 'submitted')->assertJsonCount(0, 'data.allocations');
    expect(DB::table('expense_allocations')->count())->toBe(0);
});

test('une depense approuvee s annule avec un motif, ne se supprime pas et sort des couts', function () {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();
    $id = expense($this->company, ['trip_id' => $this->trip])->json('data.id');

    $this->company->delete("expenses/{$id}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
    $this->company->put("expenses/{$id}/cancel", [])->assertJsonValidationErrorFor('reason');
    $this->company->put("expenses/{$id}/cancel", ['reason' => 'Doublon'])->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonCount(0, 'data.allocations');
    $this->company->get("trips/{$this->trip}/summary")->assertJsonPath('data.expenses.total_dzd', '0');
    foreach (['approve' => [], 'cancel' => ['reason' => 'x'], 'allocation' => ['allocation_type' => 'none'], '' => ['amount' => '5']] as $path => $data) {
        $this->company->put(rtrim("expenses/{$id}/{$path}", '/'), $data)->assertStatus(409);
    }

    $pending = expense($this->company, [], 'staff')->json('data.id');
    $this->company->delete("expenses/{$pending}")->assertNoContent();
    expect(Expense::withoutGlobalScopes()->withTrashed()->findOrFail($pending)->trashed())->toBeTrue();
    expense($this->company, ['code' => 'EXP-0002'])->assertCreated(); // le code d'une saisie supprimee redevient libre
});

test('chaque role a ses droits sur les depenses', function (string $role, array $expected) {
    purchase($this->company, ['trip_id' => $this->trip])->assertCreated();
    $submitted = fn () => expense($this->company, ['trip_id' => $this->trip], 'staff')->json('data.id');
    [$read, $create, $edit, $allocate, $approve, $delete] = $expected;
    $method = ['allocation_type' => 'proportional_quantity'];

    expect([
        $this->company->get('expenses', $role)->status(),
        expense($this->company, ['trip_id' => $this->trip], $role)->status(),
        $this->company->put('expenses/' . $submitted(), ['notes' => 'x'], $role)->status(),
        $this->company->put('expenses/' . $submitted() . '/allocation', $method, $role)->status(),
        $this->company->put('expenses/' . $submitted() . '/approve', [], $role)->status(),
        $this->company->delete('expenses/' . $submitted(), $role)->status(),
    ])->toBe($expected);

    expect(expense($this->company, ['trip_id' => $this->trip, ...$method], $role)->status())->toBe($create === 201 && $allocate === 200 ? 201 : 403)
        ->and($this->company->post('expenses/allocation-preview', ['trip_id' => $this->trip, 'amount' => '1', ...$method], $role)->status())->toBe($allocate)
        ->and($this->company->put('expenses/' . $submitted() . '/reject', ['reason' => 'x'], $role)->status())->toBe($approve)
        ->and($this->company->put('expenses/' . expense($this->company)->json('data.id') . '/cancel', ['reason' => 'x'], $role)->status())->toBe($approve);
})->with([
    'owner' => ['owner', [200, 201, 200, 200, 200, 204]],
    'admin' => ['admin', [200, 201, 200, 200, 200, 204]],
    'manager' => ['manager', [200, 201, 200, 200, 403, 403]],
    'staff' => ['staff', [200, 201, 200, 403, 403, 403]],
    'accountant' => ['accountant', [200, 403, 403, 200, 200, 403]],
]);

test('un statut envoye a la creation est ignore : personne ne s approuve soi-meme', function () {
    expense($this->company, ['status' => 'approved', 'approved_by' => $this->company->members['staff']->id, 'amount_dzd' => '1'], 'staff')->assertCreated()
        ->assertJsonPath('data.status', 'submitted')->assertJsonPath('data.approved_by', null)->assertJsonPath('data.amount_dzd', '100000.000000');
});

test('une autre entreprise ne voit ni n utilise rien', function () {
    $item = purchase($this->company, ['trip_id' => $this->trip])->json('data.items.0');
    $id = expense($this->company, ['trip_id' => $this->trip])->json('data.id');
    $other = Company::create();

    foreach (['', '/allocation', '/approve', '/reject', '/cancel'] as $path) {
        $other->put("expenses/{$id}{$path}", ['allocation_type' => 'none', 'reason' => 'x', 'amount' => '1'])->assertNotFound();
    }
    $other->get("expenses/{$id}")->assertNotFound();
    $other->get("expenses/{$id}/documents")->assertNotFound();
    $other->delete("expenses/{$id}")->assertNotFound();
    $other->get('expenses')->assertJsonCount(0, 'data')->assertJsonPath('totals.count', 0);

    expense($other, ['trip_id' => $this->trip])->assertJsonValidationErrorFor('trip_id');
    expense($other, ['purchase_id' => $item['purchase_id']])->assertJsonValidationErrorFor('purchase_id');
    $trip = $other->post('trips', ['name' => 'X', 'destination_country' => 'TR', 'currency_id' => currency('EUR')])->json('data.id');
    expense($other, ['trip_id' => $trip, 'allocation_type' => 'manual', 'parts' => [['purchase_item_id' => $item['id'], 'amount' => '100000']]])
        ->assertJsonValidationErrorFor('parts.0.purchase_item_id');
    $other->post('expenses/allocation-preview', ['trip_id' => $this->trip, 'amount' => '1', 'allocation_type' => 'none'])->assertJsonValidationErrorFor('trip_id');
    foreach (["trip_id={$this->trip}", "purchase_id={$item['purchase_id']}"] as $filter) {
        $other->get("expenses?{$filter}")->assertStatus(422);
    }

    // La base refuse aussi, meme si le code se trompait
    expect(fn () => DB::transaction(fn () => DB::table('expenses')->where('id', $id)->update(['trip_id' => $trip])))->toThrow(QueryException::class);
});

test('un voyage ou un achat annule n accepte plus de depense', function () {
    $purchase = purchase($this->company, ['trip_id' => $this->trip])->json('data.id');
    $this->company->put("purchases/{$purchase}/status", ['status' => 'cancelled', 'reason' => 'x'])->assertOk();
    expense($this->company, ['purchase_id' => $purchase])->assertStatus(409)->assertJsonPath('error.code', 'PURCHASE_LOCKED');
    $this->company->put("trips/{$this->trip}/status", ['status' => 'cancelled'])->assertOk();
    expense($this->company, ['trip_id' => $this->trip])->assertStatus(409)->assertJsonPath('error.code', 'TRIP_CANCELLED');
});

test('le taux est celui du voyage, puis reste fige', function () {
    $this->company->post('currency-exchanges', [
        'trip_id' => $this->trip, 'exchange_date' => '2026-12-10', 'paid_amount' => '25000', 'received_currency_id' => currency('EUR'), 'received_amount' => '100',
    ])->assertCreated();
    $data = ['trip_id' => $this->trip, 'currency_id' => currency('EUR'), 'amount' => '10'];
    $id = expense($this->company, $data)->assertCreated()->assertJsonPath('data.rate_origin', 'trip_exchanges')->assertJsonPath('data.amount_dzd', '2500.000000')->json('data.id');
    expense($this->company, [...$data, 'currency_id' => currency('USD')])->assertStatus(422)->assertJsonPath('error.code', 'RATE_MISSING');

    $this->company->post('exchange-rates', ['currency_id' => currency('EUR'), 'rate_type' => 'actual', 'rate' => '300', 'rate_date' => '2026-12-20'])->assertCreated();
    $this->company->put("expenses/{$id}", ['amount' => '20'])->assertOk()->assertJsonPath('data.exchange_rate', '250.00000000')->assertJsonPath('data.amount_dzd', '5000.000000');
});

test('les montants impossibles sont refuses', function (array $data, string $field) {
    expense($this->company, $data)->assertStatus(422)->assertJsonValidationErrorFor($field);
})->with([
    'nul' => [['amount' => '0'], 'amount'],
    'negatif' => [['amount' => '-5'], 'amount'],
    'texte' => [['amount' => 'mille'], 'amount'],
    'trop precis' => [['amount' => '1.0000001'], 'amount'],
    'date future' => [['expense_date' => '2027-06-01'], 'expense_date'],
    'taux nul' => [['exchange_rate' => '0'], 'exchange_rate'],
    'methode inconnue' => [['allocation_type' => 'direct'], 'allocation_type'],
]);

test('la liste se filtre et ses totaux suivent les filtres', function () {
    $purchase = purchase($this->company, ['trip_id' => $this->trip])->json('data.id');
    expense($this->company, ['purchase_id' => $purchase, 'vendor' => 'Transit Express', 'expense_category_id' => category('customs-duties'), 'amount' => '1000']);
    expense($this->company, ['trip_id' => $this->trip, 'vendor' => 'Turkish Airlines', 'expense_date' => '2026-12-01', 'amount' => '2000']);
    expense($this->company, ['vendor' => 'Loyer', 'amount' => '4000'], 'staff');
    $codes = fn (string $query) => array_column($this->company->get("expenses?{$query}")->assertOk()->json('data'), 'code');

    expect($codes(''))->toHaveCount(3)
        ->and($codes("trip_id={$this->trip}"))->toHaveCount(2)
        ->and($codes("purchase_id={$purchase}"))->toBe(['EXP-0001'])
        ->and($codes('search=airlines'))->toBe(['EXP-0002'])
        ->and($codes('status=submitted'))->toBe(['EXP-0003'])
        ->and($codes('expense_category_id=' . category('customs-duties')))->toBe(['EXP-0001'])
        ->and($codes('from=2026-12-10&to=2026-12-31&sort=-amount_dzd'))->toBe(['EXP-0003', 'EXP-0001']);
    $this->company->get('expenses')->assertJsonPath('totals', ['count' => 2, 'total_dzd' => '3000.000000', 'pending_dzd' => '4000.000000', 'unallocated_dzd' => '0']);

    $byCategory = collect($this->company->get("trips/{$this->trip}/summary")->json('data.expenses.by_category'))->pluck('total_dzd', 'expense_category_id');
    expect($byCategory->all())->toEqual([category('customs-duties') => '1000.000000', category('travel-accommodation') => '2000.000000']);
});

test('un recu se joint a la depense, et chaque changement laisse une trace', function () {
    Storage::fake('private');
    $id = expense($this->company, [], 'staff')->json('data.id');
    $file = $this->company->post("expenses/{$id}/documents", ['type' => 'receipt', 'file' => UploadedFile::fake()->image('recu.jpg')], 'staff')->assertCreated()->json('data.id');
    $this->company->get("expenses/{$id}/documents/{$file}/file", 'accountant')->assertOk();
    $this->company->post("expenses/{$id}/documents", ['type' => 'receipt', 'file' => UploadedFile::fake()->image('recu.jpg')], 'accountant')->assertForbidden();

    $this->company->put("expenses/{$id}/approve", [], 'accountant')->assertOk();
    $trail = DB::table('audit_logs')->where('auditable_id', $id)->orderBy('created_at')->orderBy('id')->get(['event', 'user_id', 'new_values']);
    expect($trail)->toHaveCount(2)
        ->and($trail->firstWhere('event', 'updated')->user_id)->toBe($this->company->members['accountant']->id)
        ->and(json_decode($trail->firstWhere('event', 'updated')->new_values, true)['status'])->toBe('approved');
});

test('une categorie utilisee ne se supprime plus', function () {
    $category = $this->company->post('expense-categories', ['name' => 'Pourboires'])->json('data.id');
    expense($this->company, ['expense_category_id' => $category])->assertCreated();
    $this->company->delete("expense-categories/{$category}")->assertStatus(409)->assertJsonPath('error.code', 'IN_USE');
});
