<?php

use App\Models\Expense;
use App\Models\IdempotencyKey;
use App\Models\Purchase;
use App\Models\Sale;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

require_once __DIR__ . '/../Catalog/helpers.php';
require_once __DIR__ . '/../Inventory/helpers.php';
require_once __DIR__ . '/../Sales/helpers.php';

beforeEach(function () {
    $this->company = Company::create('admin', 'staff');
    subscribe($this->company, 'pro');
    $this->key = (string) Str::uuid();
});

/** Le meme envoi, avec son identifiant. */
function keyed(string $key, Closure $send)
{
    test()->withHeader('Idempotency-Key', $key);
    try {
        return $send();
    } finally {
        test()->flushHeaders();
    }
}

/** @return array<string, mixed> */
function taxi(array $data = []): array
{
    return ['expense_category_id' => category('transport-shipping'), 'expense_date' => '2026-12-20', 'amount' => '1500', 'currency_id' => currency('DZD'), 'vendor' => 'Taxi', ...$data];
}

test('une depense envoyee deux fois avec la meme cle n\'est enregistree qu\'une fois', function () {
    $first = keyed($this->key, fn () => $this->company->post('expenses', taxi()))->assertCreated();
    $second = keyed($this->key, fn () => $this->company->post('expenses', taxi()))->assertCreated();

    expect($second->json('data.id'))->toBe($first->json('data.id'))
        ->and(Expense::withoutGlobalScopes()->count())->toBe(1);
    // Sans cle, chaque envoi reste une operation
    $this->company->post('expenses', taxi())->assertCreated();
    expect(Expense::withoutGlobalScopes()->count())->toBe(2);
});

test('un achat rejoue avec son code et ses lignes rend l\'achat existant', function () {
    $data = [
        'supplier_id' => supplier($this->company), 'order_date' => '2026-12-20', 'currency_id' => currency('DZD'), 'code' => 'HL-1',
        'items' => [line($this->company, 'Montre', '10', '300')], 'status' => 'ordered',
    ];
    $first = keyed($this->key, fn () => $this->company->post('purchases', $data))->assertCreated();
    // Le code est deja pris, par cet achat-la : ce n'est pas une erreur
    keyed($this->key, fn () => $this->company->post('purchases', $data))->assertCreated()->assertJsonPath('data.id', $first->json('data.id'));
    keyed((string) Str::uuid(), fn () => $this->company->post('purchases', $data))->assertUnprocessable()->assertJsonValidationErrors('code');

    expect(Purchase::withoutGlobalScopes()->count())->toBe(1)->and(DB::table('purchase_items')->count())->toBe(1);
});

test('la meme cle avec un autre contenu est signalee, et rien ne change', function () {
    $first = keyed($this->key, fn () => $this->company->post('expenses', taxi()))->json('data');

    keyed($this->key, fn () => $this->company->post('expenses', taxi(['amount' => '1800'])))
        ->assertConflict()->assertJsonPath('error.code', 'ALREADY_RECORDED')
        ->assertJsonPath('error.record', ['id' => $first['id'], 'code' => $first['code']]);

    expect(Expense::withoutGlobalScopes()->sole()->amount)->toBe('1500.000000');
});

test('une operation supprimee depuis ne revient pas avec un second envoi', function () {
    $id = keyed($this->key, fn () => $this->company->post('expenses', taxi(), 'staff'))->assertCreated()->json('data.id');
    $this->company->delete("expenses/{$id}")->assertNoContent();

    keyed($this->key, fn () => $this->company->post('expenses', taxi(), 'staff'))->assertConflict()->assertJsonPath('error.code', 'ALREADY_RECORDED');
    expect(Expense::withoutGlobalScopes()->whereNull('deleted_at')->count())->toBe(0);
});

test('une saisie refusee ne garde pas la cle : corrigee, elle passe', function () {
    keyed($this->key, fn () => $this->company->post('expenses', taxi(['amount' => '0'])))->assertUnprocessable();
    expect(IdempotencyKey::withoutGlobalScopes()->count())->toBe(0);

    keyed($this->key, fn () => $this->company->post('expenses', taxi()))->assertCreated();
    expect(IdempotencyKey::withoutGlobalScopes()->count())->toBe(1);
});

test('la cle d\'une personne ou d\'un espace ne donne rien a un autre', function () {
    $other = Company::create('staff');
    subscribe($other, 'pro');
    $mine = keyed($this->key, fn () => $this->company->post('expenses', taxi()))->json('data.id');

    $colleague = keyed($this->key, fn () => $this->company->post('expenses', taxi(), 'staff'))->assertCreated()->json('data.id');
    $foreign = keyed($this->key, fn () => $other->post('expenses', taxi()))->assertCreated()->json('data.id');

    expect([$mine, $colleague, $foreign])->toHaveCount(3)->and(count(array_unique([$mine, $colleague, $foreign])))->toBe(3);
    $other->get("expenses/{$mine}")->assertNotFound();
});

test('la cle ne remplace pas la permission : un role sans droit reste refuse', function () {
    $sale = sale($this->company, ['status' => 'draft', 'items' => [['product_id' => boxedProduct($this->company)]]])->assertCreated()->json('data.id');

    keyed($this->key, fn () => $this->company->post("sales/{$sale}/payments", cash('100'), 'staff'))->assertForbidden();
    expect(IdempotencyKey::withoutGlobalScopes()->count())->toBe(0);
});

test('ventes, paiements, retours, receptions et stock : un second envoi ne compte pas', function () {
    $product = boxedProduct($this->company);
    $purchase = ordered($this->company, $product, '100', '300');

    $once = function (string $path, array $data) {
        $key = (string) Str::uuid();
        keyed($key, fn () => $this->company->post($path, $data))->assertCreated();

        return keyed($key, fn () => $this->company->post($path, $data))->assertCreated();
    };

    $once("purchases/{$purchase}/receptions", ['received_date' => '2026-12-21', 'rest' => 'later', 'items' => [
        ['purchase_item_id' => DB::table('purchase_items')->value('id'), 'quantity' => '40'],
    ]]);
    expect(DB::table('purchase_receptions')->count())->toBe(1);

    $once("purchases/{$purchase}/payments", ['payment_method_id' => DB::table('payment_methods')->value('id'), 'currency_id' => currency('DZD'), 'amount' => '100', 'payment_date' => '2026-12-21']);
    expect(DB::table('purchase_payments')->count())->toBe(1);

    $sale = $once('sales', ['status' => 'confirmed', 'sale_date' => '2026-12-22', 'customer_id' => customer($this->company), 'items' => [
        ['product_id' => $product, 'unit_id' => unit('pcs'), 'quantity' => '10', 'unit_price' => '500'],
    ]])->json('data');
    expect(Sale::withoutGlobalScopes()->count())->toBe(1);

    $once("sales/{$sale['id']}/payments", cash('200'));
    expect(DB::table('sale_payments')->count())->toBe(1);

    $once("sales/{$sale['id']}/returns", ['return_date' => '2026-12-22', 'reason' => 'defective', 'items' => [
        ['sale_item_id' => $sale['items'][0]['id'], 'quantity' => '1', 'restock' => true],
    ]]);
    expect(DB::table('sale_returns')->count())->toBe(1);

    $once('inventory/adjustments', ['product_id' => $product, 'type' => 'decrease', 'reason' => 'damaged', 'quantity' => '1', 'adjustment_date' => '2026-12-22']);
    expect(DB::table('inventory_adjustments')->count())->toBe(1);

    $once('currency-exchanges', ['exchange_date' => '2026-12-20', 'received_currency_id' => currency('EUR'), 'paid_amount' => '25000', 'received_amount' => '100']);
    expect(DB::table('currency_exchanges')->count())->toBe(1);

    expectBalancedStock();
});

test('une cle qui n\'est pas un identifiant est refusee, et les cles anciennes s\'effacent', function () {
    keyed('1234', fn () => $this->company->post('expenses', taxi()))->assertBadRequest()->assertJsonPath('error.code', 'INVALID_IDEMPOTENCY_KEY');

    keyed($this->key, fn () => $this->company->post('expenses', taxi()))->assertCreated();
    $this->artisan('model:prune', ['--model' => [IdempotencyKey::class]])->assertSuccessful();
    expect(IdempotencyKey::withoutGlobalScopes()->count())->toBe(1);
    $this->travel(181)->days();
    $this->artisan('model:prune', ['--model' => [IdempotencyKey::class]])->assertSuccessful();
    expect(IdempotencyKey::withoutGlobalScopes()->count())->toBe(0);
});

test('produits recents pour la saisie hors connexion : les derniers achetes d\'abord, ceux de l\'espace seulement', function () {
    $other = Company::create();
    boxedProduct($other, ['name' => 'Etranger']);
    $old = boxedProduct($this->company, ['name' => 'Ancien']);
    $recent = boxedProduct($this->company, ['name' => 'Recent']);
    DB::table('products')->update(['created_at' => '2026-01-01']);
    ordered($this->company, $recent, '10', '100');

    $this->company->get('products/options?recent=500', 'staff')->assertOk()
        ->assertJsonPath('data.*.name', ['Recent', 'Ancien'])->assertJsonStructure(['data' => [['packagings', 'variants', 'base_unit']]]);
    $this->company->get('products/options?recent=1')->assertJsonPath('data.*.id', [$recent]);
    $this->company->get('products/options?recent=501')->assertUnprocessable();
    expect($old)->not->toBe($recent);
});
