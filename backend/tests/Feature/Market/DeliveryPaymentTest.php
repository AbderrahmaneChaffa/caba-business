<?php

use App\Models\MarketOrder;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    Storage::fake('media');
    Notification::fake();
    $this->ours = Company::create('accountant');
    $this->store = openStore($this->ours);
    $this->watch = publish($this->ours);
    /** Commande livree a Alger : 2 500 DA et 400 DA de livraison. */
    $this->accept = function (int $quantity = 1): array {
        $placed = order([wants($this->watch, $quantity)]);
        $order = receivedOrder($this->ours, $placed);

        return [$placed, setOrder($this->ours, $order['id'], 'confirmed')->assertOk()->json('data')];
    };
    $this->group = fn (string $group) => $this->ours->get("store/orders?group={$group}")->assertOk();
    $this->pay = fn (array $order, string $amount) => $this->ours->post("sales/{$order['sale']['id']}/payments", [...cash($amount), 'payment_date' => now('Africa/Algiers')->toDateString()]);
});

test('un tarif change pour les prochains acheteurs, jamais pour une commande passee', function () {
    [$placed, $order] = ($this->accept)();
    $lines = [wants($this->watch)];
    $this->ours->put('store/rates', ['rates' => [['wilaya' => 16, 'fee' => '650.50']]])->assertOk();

    tracked($placed)->assertJsonPath('data.delivery_fee', '400.000000')->assertJsonPath('data.total', '2900.000000');
    expect($this->ours->get("sales/{$order['sale']['id']}")->json('data.total_amount'))->toBe('2900.000000');

    // L'ancien total, encore affiche chez un autre acheteur, ne passe plus ; le nouveau si
    order($lines, ['expected_total' => '2900'])->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');
    tracked(order($lines))->assertJsonPath('data.delivery_fee', '650.500000')->assertJsonPath('data.total', '3150.500000');

    // Oran n'est plus livree : seul le retrait y reste possible
    order($lines, ['wilaya' => 31, 'expected_total' => '3200'])->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');
    tracked(order($lines, ['wilaya' => 31, 'fulfilments' => [$this->store->slug => 'pickup']]))
        ->assertJsonPath('data.delivery_fee', '0.000000')->assertJsonPath('data.payment_method', 'pay_at_pickup');
});

test('une commande livree reste a encaisser jusqu a son dernier dinar', function () {
    [$placed, $order] = ($this->accept)();
    expect(($this->group)('to_collect')->json('data'))->toBe([]);
    tracked($placed)->assertJsonPath('data.payment_status', 'pending');

    // Le livreur n'a pas encore reverse l'argent
    setOrder($this->ours, $order['id'], 'delivered')->assertOk()->assertJsonPath('data.payment_status', 'pending');
    ($this->group)('to_collect')->assertJsonPath('data.0.id', $order['id'])->assertJsonPath('counts.to_collect', 1)->assertJsonPath('counts.done', 1);

    ($this->pay)($order, '1000')->assertCreated();
    tracked($placed)->assertJsonPath('data.payment_status', 'partial');
    ($this->group)('to_collect')->assertJsonPath('data.0.sale.balance_due', '1900.000000');

    ($this->pay)($order, '1900')->assertCreated();
    tracked($placed)->assertJsonPath('data.payment_status', 'paid');
    ($this->group)('to_collect')->assertJsonPath('data', [])->assertJsonPath('counts.to_collect', 0);

    // Deja payee : un second encaissement est refuse
    ($this->pay)($order, '2900')->assertUnprocessable();
});

test('l argent a encaisser d une boutique ne se voit pas depuis une autre', function () {
    [, $order] = ($this->accept)();
    setOrder($this->ours, $order['id'], 'delivered')->assertOk();
    $theirs = Company::create();
    openStore($theirs);

    $theirs->get('store/orders?group=to_collect')->assertOk()->assertJsonPath('data', [])->assertJsonPath('counts.to_collect', 0);
    $theirs->post("sales/{$order['sale']['id']}/payments", [...cash('2900'), 'payment_date' => now('Africa/Algiers')->toDateString()])->assertNotFound();
});

test('une livraison non remise rend les pieces ; l argent deja recu se rembourse d abord', function () {
    [$placed, $order] = ($this->accept)(2);
    setOrder($this->ours, $order['id'], 'shipped', ['carrier' => 'Livreur Express'])->assertOk();
    ($this->pay)($order, '500')->assertCreated();
    $refused = setOrder($this->ours, $order['id'], 'cancelled', ['reason' => 'Absent deux fois']);
    $refused->assertStatus(409);
    tracked($placed)->assertJsonPath('data.status', 'shipped');

    $payment = $this->ours->get("sales/{$order['sale']['id']}")->json('data.payments.0.id');
    $this->ours->post("sales/{$order['sale']['id']}/payments/{$payment}/cancel", ['reason' => 'Rendu au client'])->assertOk();
    setOrder($this->ours, $order['id'], 'cancelled', ['reason' => 'Absent deux fois'])->assertOk()->assertJsonPath('data.payment_status', null);
    tracked($placed)->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.status_reason', 'Absent deux fois');
    ['on_hand' => $left, 'reserved' => $reserved] = level($this->ours, $this->watch['product']['id']);
    expect([(int) $left, (int) $reserved])->toBe([20, 0]);
});

test('un retour complet rembourse les articles, la livraison reste due', function () {
    [$placed, $order] = ($this->accept)();
    setOrder($this->ours, $order['id'], 'delivered', ['payment' => cash('2900')])->assertOk();
    $item = $this->ours->get("sales/{$order['sale']['id']}")->json('data.items.0.id');
    $this->ours->post("sales/{$order['sale']['id']}/returns", [
        'return_date' => now('Africa/Algiers')->toDateString(), 'reason' => 'defective', 'items' => [['sale_item_id' => $item, 'quantity' => '1']], 'refund' => cash('2500'),
    ])->assertCreated();

    tracked($placed)->assertJsonPath('data.status', 'refunded')->assertJsonPath('data.payment_status', 'refunded');
    ($this->group)('to_collect')->assertJsonPath('counts.to_collect', 0);
});

test('aucune commission n est retenue, et son champ ne sort nulle part', function () {
    [$placed, $order] = ($this->accept)(3);
    $fees = CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->pluck('platform_fee')->unique()->all());

    expect($fees)->toBe(['0.000000']);
    foreach ([$placed, tracked($placed), $this->ours->get("store/orders/{$order['id']}"), ($this->group)('open')] as $response) {
        expect($response->getContent())->not->toContain('platform_fee');
    }
});
