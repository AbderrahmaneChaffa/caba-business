<?php

use App\Models\Listing;
use App\Models\MarketOrder;
use App\Models\Notice;
use App\Models\SystemSetting;
use App\Notifications\MarketOrdersWaiting;
use App\Notifications\MarketOrderUpdate;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

require_once __DIR__ . '/helpers.php';

beforeEach(function () {
    Storage::fake('media');
    Notification::fake();
    $this->ours = Company::create('manager', 'staff', 'accountant');
    $this->store = openStore($this->ours);
    $this->cart = fn (array $lines, array $data = []) => visitor('cart', 'POST', ['lines' => $lines, ...$data]);
    /** Stock et part reservee du produit d'une annonce. */
    $this->stock = fn (array $listing) => array_map('intval', array_intersect_key(level($this->ours, $listing['product']['id']), ['on_hand' => 1, 'reserved' => 1]));
});

test('le panier est relu aux prix du serveur, par boutique, avec les frais de chacune', function () {
    $theirs = Company::create();
    $other = openStore($theirs, ['name' => 'Autre boutique', 'delivery_enabled' => true, 'pickup_enabled' => true, 'free_delivery_from' => '5000']);
    $watch = publish($this->ours);
    $lamp = publish($theirs, ['title' => 'Lampe', 'price' => '3000', 'promo_price' => '2600']);

    // Un prix envoye par le navigateur est ignore
    $cart = ($this->cart)([[...wants($watch, 2), 'price' => '1'], wants($watch), wants($lamp, 2)], ['wilaya' => 16])->assertOk();
    expect($cart->json('data.stores'))->toHaveCount(2)
        ->and($cart->json('data.stores.0.lines'))->toHaveCount(1)
        ->and($cart->json('data.stores.0.lines.0'))->toMatchArray(['quantity' => 3, 'price' => '2500.000000', 'total' => '7500.000000', 'issue' => null, 'available' => null])
        ->and($cart->json('data.stores.0'))->toMatchArray(['fulfilment' => 'delivery', 'payment_method' => 'cash_on_delivery', 'delivery_fee' => '400.000000', 'total' => '7900.000000'])
        // Livraison offerte a partir de 5 000 DA dans la seconde
        ->and($cart->json('data.stores.1'))->toMatchArray(['subtotal' => '5200.000000', 'delivery_fee' => '0.000000'])
        ->and($cart->json('data'))->toMatchArray(['subtotal' => '12700.000000', 'delivery_fee' => '400.000000', 'total' => '13100.000000', 'is_ready' => true, 'gone' => []]);

    // Sans wilaya, les frais restent inconnus ; une wilaya non livree bloque ; le retrait ne coute rien
    ($this->cart)([wants($watch)])->assertJsonPath('data.is_ready', false)->assertJsonPath('data.stores.0.delivery_fee', null)->assertJsonPath('data.stores.0.is_undeliverable', false);
    ($this->cart)([wants($watch)], ['wilaya' => 33])->assertJsonPath('data.is_ready', false)->assertJsonPath('data.stores.0.is_undeliverable', true);
    ($this->cart)([wants($watch)], ['fulfilments' => [$this->store->slug => 'pickup']])
        ->assertJsonPath('data.is_ready', true)->assertJsonPath('data.total', '2500.000000')->assertJsonPath('data.stores.0.payment_method', 'pay_at_pickup');

    // Trop demande, puis epuise, puis retire de la vente
    ($this->cart)([wants($watch, 21)], ['wilaya' => 16])->assertJsonPath('data.stores.0.lines.0.issue', 'limited')->assertJsonPath('data.stores.0.lines.0.available', 20)->assertJsonPath('data.is_ready', false);
    adjust($this->ours, $watch['product']['id'], ['quantity' => '20'])->assertCreated();
    ($this->cart)([wants($watch)], ['wilaya' => 16])->assertJsonPath('data.stores.0.lines.0.issue', 'out')->assertJsonPath('data.total', '400.000000')->assertJsonPath('data.is_ready', false);
    $this->ours->put("store/listings/{$watch['id']}/status", ['action' => 'pause'])->assertOk();
    ($this->cart)([wants($watch), wants($lamp)], ['wilaya' => 16])->assertJsonPath('data.gone.0.listing_id', $watch['id'])->assertJsonCount(1, 'data.stores')->assertJsonPath('data.is_ready', false);
});

test('un visiteur commande sans compte : une commande par boutique, un numero et une cle chacune', function () {
    $theirs = Company::create();
    openStore($theirs);
    $watch = publish($this->ours);
    $lamp = publish($theirs, ['title' => 'Lampe', 'price' => '900']);
    $placed = order([wants($watch, 2), wants($lamp)], ['note' => 'Appelez avant de passer'])->assertCreated()->assertJsonCount(2, 'data');

    foreach ([0, 1] as $index) {
        expect($placed->json("data.{$index}.number"))->toMatch('/^CM-[A-Z2-9]{4}-[A-Z2-9]{4}$/')->and($placed->json("data.{$index}.key"))->toHaveLength(64);
    }
    // Chaque boutique ne recoit que la sienne
    $mine = receivedOrder($this->ours, $placed, $placed->json('data.0.total') === '5400.000000' ? 0 : 1);
    expect($this->ours->get('store/orders')->json('data'))->toHaveCount(1)
        ->and($theirs->get('store/orders')->json('data'))->toHaveCount(1)
        ->and($mine)->toMatchArray([
            'status' => 'pending', 'next_statuses' => ['confirmed', 'refused'], 'contact_name' => 'Amina Haddad', 'wilaya' => 16, 'address' => '5 rue des Pins',
            'subtotal' => '5000.000000', 'delivery_fee' => '400.000000', 'total' => '5400.000000', 'payment_status' => 'pending', 'sale' => null,
        ])
        ->and($mine['items'][0])->toMatchArray(['title' => 'Montre classique', 'quantity' => 2, 'unit_price' => '2500.000000', 'is_short' => false])
        ->and(($this->stock)($watch))->toBe(['on_hand' => 20, 'reserved' => 2])
        ->and(DB::table('sales')->count())->toBe(0)
        // Rien n'est un client tant que le commercant n'a pas accepte
        ->and(DB::table('customers')->count())->toBe(0);
});

test('un total, un prix ou une quantite falsifies ne passent pas', function () {
    $watch = publish($this->ours, ['stock' => '3']);

    order([wants($watch)], ['expected_total' => '1'])->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');
    order([wants($watch, 4)], ['expected_total' => '10400'])->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');
    order([wants($watch, 2), wants($watch, 2)], ['expected_total' => '10400'])->assertStatus(409);
    foreach ([0, -1, 1.5, 1000, 'x'] as $quantity) {
        order([['listing_id' => $watch['id'], 'quantity' => $quantity]], ['expected_total' => '0'])->assertUnprocessable()->assertJsonValidationErrors('lines.0.quantity');
    }
    order([['listing_id' => (string) Str::uuid(), 'quantity' => 1]], ['expected_total' => '0'])->assertStatus(409);
    order([], ['expected_total' => '0'])->assertUnprocessable()->assertJsonValidationErrors('lines');

    // Le prix monte pendant que l'acheteur remplit le formulaire
    $seen = ($this->cart)([wants($watch)], ['wilaya' => 16])->json('data.total');
    $this->ours->put("store/listings/{$watch['id']}", ['price' => '2700', 'title' => 'Montre classique', 'market_category_id' => marketCategory()])->assertOk();
    order([wants($watch)], ['expected_total' => $seen])->assertStatus(409)->assertJsonPath('error.code', 'CART_CHANGED');

    expect(DB::table('market_orders')->count())->toBe(0)->and(DB::table('market_checkouts')->count())->toBe(0)
        ->and(($this->stock)($watch))->toBe(['on_hand' => 3, 'reserved' => 0]);
    order([wants($watch)])->assertCreated()->assertJsonPath('data.0.total', '3100.000000');
});

test('les coordonnees necessaires sont exigees, et seulement elles', function () {
    $watch = publish($this->ours);

    order([wants($watch)], ['contact_name' => '', 'contact_phone' => '12', 'contact_email' => 'non'])->assertUnprocessable()->assertJsonValidationErrors(['contact_name', 'contact_phone', 'contact_email']);
    order([wants($watch)], ['address' => null])->assertUnprocessable()->assertJsonValidationErrors('address');
    order([wants($watch)], ['wilaya' => null, 'expected_total' => '2500'])->assertStatus(409);
    visitor('orders', 'POST', ['lines' => [wants($watch)]])->assertStatus(400)->assertJsonPath('error.code', 'INVALID_IDEMPOTENCY_KEY');

    // Un retrait ne garde pas l'adresse de l'acheteur
    $placed = order([wants($watch)], ['fulfilments' => [$this->store->slug => 'pickup']])->assertCreated()->assertJsonPath('data.0.total', '2500.000000');
    expect(receivedOrder($this->ours, $placed))->toMatchArray(['fulfilment' => 'pickup', 'payment_method' => 'pay_at_pickup', 'wilaya' => null, 'address' => null, 'commune' => null]);
});

test('un panier envoye deux fois n est enregistre qu une fois', function () {
    $watch = publish($this->ours);
    $key = (string) Str::uuid();
    $first = order([wants($watch, 2)], ['contact_email' => 'amina@example.test'], $key)->assertCreated();
    $again = order([wants($watch, 2)], ['contact_email' => 'amina@example.test', 'expected_total' => '5400.000000'], $key)->assertCreated();

    expect($again->json('data'))->toBe($first->json('data'))
        ->and(DB::table('market_orders')->count())->toBe(1)->and(($this->stock)($watch)['reserved'])->toBe(2);
    // Une seule annonce au commercant, un seul e-mail a l'acheteur
    Notification::assertSentOnDemandTimes(MarketOrderUpdate::class, 1);
    order([wants($watch, 3)], [], $key)->assertStatus(409)->assertJsonPath('error.code', 'ALREADY_RECORDED');
});

test('les pieces d une commande en attente ne se vendent plus, ni en ligne ni en boutique', function () {
    $watch = publish($this->ours, ['stock' => '5']);
    $order = receivedOrder($this->ours, order([wants($watch, 4)]));

    visitor("listings/{$watch['slug']}")->assertJsonPath('data.availability', 'low')->assertJsonPath('data.left', 1);
    order([wants($watch, 2)], ['expected_total' => '5400'])->assertStatus(409);
    sale($this->ours, ['items' => [['product_id' => $watch['product']['id'], 'quantity' => '2']]])->assertUnprocessable()
        ->assertJsonPath('errors', ['items.0.quantity' => [__('validation.stock_reserved', ['available' => '1', 'reserved' => '4'])]]);
    $main = $order['warehouse']['id'];
    transfer($this->ours, $watch['product']['id'], $main, warehouse($this->ours), '2')->assertUnprocessable();
    $this->ours->get("sales/hint?product_id={$watch['product']['id']}")->assertOk()->assertJsonPath('data.on_hand', '5.000000')->assertJsonPath('data.reserved', '4.000000');
    sale($this->ours, ['items' => [['product_id' => $watch['product']['id'], 'quantity' => '1']]])->assertCreated();
    expect(found('in_stock=1'))->toBe([]);

    // Refusee : tout redevient disponible
    setOrder($this->ours, $order['id'], 'refused')->assertUnprocessable()->assertJsonValidationErrors('reason');
    setOrder($this->ours, $order['id'], 'refused', ['reason' => 'Produit abîmé'])->assertOk()->assertJsonPath('data.status', 'refused')->assertJsonPath('data.payment_status', null);
    expect(($this->stock)($watch))->toBe(['on_hand' => 4, 'reserved' => 0]);
    visitor("listings/{$watch['slug']}")->assertJsonPath('data.left', 4);
    setOrder($this->ours, $order['id'], 'confirmed')->assertStatus(409)->assertJsonPath('error.code', 'INVALID_TRANSITION');
});

test('accepter une commande enregistre une vente ordinaire, une seule fois', function () {
    $product = boxedProduct($this->ours);
    stocked($this->ours, $product, '1', '900');
    $watch = publish($this->ours, ['stock' => '4'], $product); // une piece a 900 DA, quatre a 1 000 DA
    $placed = order([wants($watch, 3)]);
    $order = receivedOrder($this->ours, $placed);
    $accepted = setOrder($this->ours, $order['id'], 'confirmed', as: 'staff')->assertOk()->assertJsonPath('data.status', 'confirmed')->json('data');

    $sale = $this->ours->get("sales/{$accepted['sale']['id']}")->assertOk()->json('data');
    expect($sale)->toMatchArray([
        'source' => 'market', 'status' => 'confirmed', 'total_amount' => '7900.000000', 'shipping_cost' => '400.000000', 'balance_due' => '7900.000000',
        'revenue' => '7500.000000', 'cost_of_goods' => '2900.000000', 'payment_status' => 'unpaid', 'next_statuses' => [],
    ])->and($sale['market_order'])->toMatchArray(['id' => $order['id'], 'number' => $order['number']])
        ->and($sale['customer'])->toMatchArray(['code' => 'CLI-0001', 'name' => 'Amina Haddad', 'phone' => '0661 22 33 44'])
        ->and(($this->stock)($watch))->toBe(['on_hand' => 2, 'reserved' => 0])
        ->and($this->ours->get('sales?source=market')->json('data'))->toHaveCount(1)
        ->and($this->ours->get('sales?source=internal')->json('data'))->toHaveCount(0)
        ->and(Listing::withoutGlobalScopes()->value('sold_count'))->toBe(3);
    expectBalancedStock();

    // Second appui, ou un autre membre au meme moment
    setOrder($this->ours, $order['id'], 'confirmed')->assertStatus(409);
    expect(DB::table('sales')->count())->toBe(1);

    // Le meme telephone, ecrit autrement, retrouve le meme client sans changer sa fiche
    $second = receivedOrder($this->ours, order([wants($watch)], ['contact_name' => 'A. Haddad', 'contact_phone' => '+213 661-22-33-44']));
    setOrder($this->ours, $second['id'], 'confirmed')->assertOk()->assertJsonPath('data.customer.name', 'Amina Haddad');
    expect(DB::table('customers')->count())->toBe(1);
});

test('une vente de Caba Market ne se defait que depuis sa commande', function () {
    $watch = publish($this->ours, ['stock' => '5', 'quantity_left' => 3]);
    $order = receivedOrder($this->ours, order([wants($watch, 2)]));
    $sale = setOrder($this->ours, $order['id'], 'confirmed')->assertOk()->json('data.sale.id');
    visitor("listings/{$watch['slug']}")->assertJsonPath('data.left', 1);

    $this->ours->put("sales/{$sale}/status", ['status' => 'cancelled', 'reason' => 'Erreur'])->assertStatus(409)->assertJsonPath('error.code', 'MARKET_SALE');
    $this->ours->put("sales/{$sale}/status", ['status' => 'draft'])->assertStatus(409)->assertJsonPath('error.code', 'MARKET_SALE');
    $this->ours->put("sales/{$sale}", ['shipping_cost' => '0'])->assertStatus(409);
    $this->ours->delete("sales/{$sale}")->assertStatus(409);

    // Payee, elle ne s'annule pas sans annuler le paiement
    $payment = $this->ours->post("sales/{$sale}/payments", cash('1000'))->assertCreated()->json('data.payments.0.id');
    setOrder($this->ours, $order['id'], 'cancelled', ['reason' => 'Client injoignable'])->assertStatus(409)->assertJsonPath('error.code', 'HAS_PAYMENTS');
    $this->ours->post("sales/{$sale}/payments/{$payment}/cancel", ['reason' => 'Erreur'])->assertOk();

    setOrder($this->ours, $order['id'], 'cancelled', ['reason' => 'Client injoignable'])->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.sale.status', 'cancelled');
    expect(($this->stock)($watch))->toBe(['on_hand' => 5, 'reserved' => 0])
        ->and(DB::table('listings')->first(['quantity_left', 'sold_count']))->toEqual((object) ['quantity_left' => 3, 'sold_count' => 0]);
    expectBalancedStock();
    $this->ours->put("sales/{$sale}/status", ['status' => 'draft'])->assertStatus(409);
});

test('une commande avance jusqu a la livraison, avec son paiement', function () {
    $watch = publish($this->ours);
    $order = receivedOrder($this->ours, order([wants($watch)]));
    setOrder($this->ours, $order['id'], 'preparing')->assertStatus(409);
    setOrder($this->ours, $order['id'], 'delivered')->assertStatus(409);
    setOrder($this->ours, $order['id'], 'confirmed')->assertOk();
    setOrder($this->ours, $order['id'], 'preparing')->assertOk()->assertJsonPath('data.next_statuses', ['ready', 'shipped', 'delivered', 'cancelled']);
    setOrder($this->ours, $order['id'], 'shipped', ['carrier' => 'Livreur Express', 'tracking_number' => 'LX-1'])->assertOk()->assertJsonPath('data.tracking_number', 'LX-1');
    $this->ours->put("store/orders/{$order['id']}/parcel", ['carrier' => 'Livreur Express', 'tracking_number' => 'LX-2'])->assertOk()->assertJsonPath('data.tracking_number', 'LX-2');
    setOrder($this->ours, $order['id'], 'preparing')->assertStatus(409);

    setOrder($this->ours, $order['id'], 'delivered', ['payment' => cash('99999')])->assertUnprocessable()->assertJsonValidationErrors('payment.amount');
    $done = setOrder($this->ours, $order['id'], 'delivered', ['payment' => cash('2900')])->assertOk()->json('data');
    expect($done)->toMatchArray(['status' => 'delivered', 'payment_status' => 'paid', 'next_statuses' => []])
        ->and(array_column($done['events'], 'status'))->toBe(['pending', 'confirmed', 'preparing', 'shipped', 'delivered'])
        ->and($done['events'][0])->toMatchArray(['actor' => 'customer', 'by' => null])
        ->and($done['events'][1]['by'])->toBe($this->ours->members['owner']->name);
    setOrder($this->ours, $order['id'], 'cancelled', ['reason' => 'Trop tard'])->assertStatus(409);

    // Un retrait ne s'expedie pas
    $pickup = receivedOrder($this->ours, order([wants($watch)], ['fulfilments' => [$this->store->slug => 'pickup']]));
    setOrder($this->ours, $pickup['id'], 'confirmed')->assertOk()->assertJsonPath('data.next_statuses', ['preparing', 'ready', 'delivered', 'cancelled']);
    setOrder($this->ours, $pickup['id'], 'shipped')->assertStatus(409);
});

test('une commande rendue et remboursee le montre, et l oublie si le retour est annule', function () {
    $watch = publish($this->ours);
    $placed = order([wants($watch, 2)], ['fulfilments' => [$this->store->slug => 'pickup']]);
    $order = receivedOrder($this->ours, $placed);
    $sale = setOrder($this->ours, $order['id'], 'confirmed')->json('data.sale.id');
    setOrder($this->ours, $order['id'], 'delivered', ['payment' => cash('5000')])->assertOk();
    $item = $this->ours->get("sales/{$sale}")->json('data.items.0.id');
    $return = fn (string $quantity) => $this->ours->post("sales/{$sale}/returns", ['return_date' => now('Africa/Algiers')->toDateString(), 'reason' => 'defective', 'items' => [['sale_item_id' => $item, 'quantity' => $quantity]], 'refund' => cash(bcmul($quantity, '2500'))]);

    $return('1')->assertCreated();
    tracked($placed)->assertJsonPath('data.status', 'delivered');
    $returns = $return('1')->assertCreated()->json('data.returns');
    tracked($placed)->assertJsonPath('data.status', 'refunded')->assertJsonPath('data.payment_status', 'refunded');

    $refund = collect($this->ours->get("sales/{$sale}")->json('data.payments'))->where('type', 'refund')->last()['id'];
    $this->ours->post("sales/{$sale}/payments/{$refund}/cancel", ['reason' => 'Erreur'])->assertOk();
    tracked($placed)->assertJsonPath('data.status', 'delivered')->assertJsonPath('data.payment_status', 'refund_due');

    // Les pieces rendues, promises depuis a un autre acheteur, ne repartent pas avec le premier
    $stock = ($this->stock)($watch)['on_hand'];
    order([wants($watch, $stock)])->assertCreated();
    $this->ours->post("sales/{$sale}/returns/{$returns[1]['id']}/cancel", ['reason' => 'Garde finalement'])->assertStatus(409)->assertJsonPath('error.code', 'STOCK_RESERVED');
});

test('l acheteur suit sa commande avec sa cle, ou son numero et son telephone, et rien d autre', function () {
    $watch = publish($this->ours);
    $placed = order([wants($watch)], ['contact_email' => 'amina@example.test']);
    ['number' => $number, 'key' => $key] = $placed->json('data.0');
    $other = order([wants($watch)], ['contact_phone' => '0770 00 00 00'])->json('data.0');

    $page = tracked($placed)->assertOk()->assertJsonPath('data.can_cancel', true)->assertJsonPath('data.contact_name', 'Amina Haddad');
    expect(array_keys($page->json('data')))->toEqualCanonicalizing([
        'number', 'status', 'fulfilment', 'total', 'created_at', 'payment_status', 'contact_name', 'contact_phone', 'contact_email', 'commune', 'address', 'note', 'wilaya',
        'subtotal', 'delivery_fee', 'payment_method', 'carrier', 'tracking_number', 'status_reason', 'expires_at', 'paid_amount', 'can_cancel', 'is_saved', 'can_claim', 'claim', 'store', 'items', 'events',
    ])->and(array_keys($page->json('data.items.0')))->toEqualCanonicalizing(['title', 'unit_names', 'quantity', 'unit_price', 'line_total', 'variant', 'slug', 'image'])
        ->and(array_keys($page->json('data.events.0')))->toEqualCanonicalizing(['status', 'actor', 'at']);

    foreach (['', 'x', str_repeat('0', 64), $other['key']] as $wrong) {
        visitor("orders/{$number}", headers: ['X-Order-Key' => $wrong])->assertNotFound();
        visitor("orders/{$number}/cancel", 'POST', headers: ['X-Order-Key' => $wrong])->assertNotFound();
    }
    visitor('orders/CM-AAAA-AAAA', headers: ['X-Order-Key' => $key])->assertNotFound();

    visitor('orders/find', 'POST', ['number' => strtolower(str_replace('-', ' ', $number)), 'phone' => '+213661223344'])->assertOk()->assertJsonPath('data.key', $key);
    visitor('orders/find', 'POST', ['number' => $number, 'phone' => '0770 00 00 00'])->assertNotFound();
    visitor('orders/find', 'POST', ['number' => $number, 'phone' => ''])->assertUnprocessable();
    // Cinq essais par minute pour une commande, meme depuis plusieurs adresses
    foreach (range(1, 3) as $try) {
        $last = visitor('orders/find', 'POST', ['number' => $number, 'phone' => "066122334{$try}"]);
    }
    $last->assertStatus(429);

    // Le marche ferme : la commande se suit et s'annule toujours, mais plus rien ne se commande
    openMarket(false);
    tracked($placed)->assertOk();
    visitor('orders', 'POST', [])->assertStatus(403);
    visitor("orders/{$number}/cancel", 'POST', headers: ['X-Order-Key' => $key])->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.can_cancel', false);
    expect(($this->stock)($watch)['reserved'])->toBe(1);
    visitor("orders/{$number}/cancel", 'POST', headers: ['X-Order-Key' => $key])->assertStatus(409)->assertJsonPath('error.code', 'ORDER_ACCEPTED');
});

test('l acheteur ne peut plus annuler une commande acceptee', function () {
    $watch = publish($this->ours);
    $placed = order([wants($watch)]);
    setOrder($this->ours, receivedOrder($this->ours, $placed)['id'], 'confirmed')->assertOk();

    visitor("orders/{$placed->json('data.0.number')}/cancel", 'POST', headers: ['X-Order-Key' => $placed->json('data.0.key')])->assertStatus(409)->assertJsonPath('error.code', 'ORDER_ACCEPTED');
    tracked($placed)->assertJsonPath('data.status', 'confirmed')->assertJsonPath('data.payment_status', 'pending');
});

test('une commande sans reponse expire et rend ses pieces', function () {
    SystemSetting::store(['market_order_hours' => 48]);
    $watch = publish($this->ours, ['quantity_left' => 2]);
    $placed = order([wants($watch, 2)], ['contact_email' => 'amina@example.test']);
    $late = receivedOrder($this->ours, $placed);
    $this->artisan('market:orders')->assertSuccessful();
    tracked($placed)->assertJsonPath('data.status', 'pending');
    visitor("listings/{$watch['slug']}")->assertJsonPath('data.availability', 'out');

    $this->travel(48)->hours();
    $this->artisan('market:orders')->assertSuccessful();
    $page = tracked($placed)->assertJsonPath('data.status', 'cancelled')->json('data');
    expect(end($page['events']))->toMatchArray(['status' => 'cancelled', 'actor' => 'system'])->and(($this->stock)($watch)['reserved'])->toBe(0);
    visitor("listings/{$watch['slug']}")->assertJsonPath('data.left', 2);
    Notification::assertSentOnDemand(MarketOrderUpdate::class, fn (MarketOrderUpdate $mail) => $mail->kind === 'expired');
    setOrder($this->ours, $late['id'], 'confirmed')->assertStatus(409);
});

test('une correction de stock peut entamer une reservation : l acceptation est alors refusee', function () {
    $watch = publish($this->ours, ['stock' => '3']);
    $order = receivedOrder($this->ours, order([wants($watch, 3)]));
    adjust($this->ours, $watch['product']['id'], ['quantity' => '1'])->assertCreated();

    $this->ours->get("store/orders/{$order['id']}")->assertJsonPath('data.items.0.is_short', true);
    setOrder($this->ours, $order['id'], 'confirmed')->assertStatus(409)->assertJsonPath('error.code', 'INSUFFICIENT_STOCK')->assertJsonPath('error.available', '2.000000');
    expect(DB::table('sales')->count())->toBe(0)->and(DB::table('customers')->count())->toBe(0)
        ->and(MarketOrder::withoutGlobalScopes()->value('status'))->toBe('pending');
    visitor("listings/{$watch['slug']}")->assertJsonPath('data.availability', 'out');
});

test('un carton dont le contenu change apres la commande se vend tel qu il a ete commande', function () {
    $product = boxedProduct($this->ours);
    $box = publish($this->ours, ['stock' => '200', 'unit_id' => unit('ctn'), 'price' => '60000'], $product);
    $order = receivedOrder($this->ours, order([wants($box, 2)]));
    expect(($this->stock)($box))->toBe(['on_hand' => 200, 'reserved' => 80]);
    $this->ours->put("products/{$product}", ['packagings' => [['unit_id' => unit('ctn'), 'quantity' => '50']]])->assertOk();

    $sale = setOrder($this->ours, $order['id'], 'confirmed')->assertOk()->json('data.sale.id');
    expect($this->ours->get("sales/{$sale}")->json('data'))->total_amount->toBe('120400.000000')
        ->and($this->ours->get("sales/{$sale}")->json('data.items.0'))->toMatchArray(['quantity_base' => '80.000000', 'line_total' => '120000.000000'])
        ->and(($this->stock)($box))->toBe(['on_hand' => 120, 'reserved' => 0]);
});

test('les variantes se reservent chacune de leur cote', function () {
    $product = boxedProduct($this->ours, ['variants' => [['name' => 'Noir'], ['name' => 'Blanc']]]);
    [$black, $white] = array_column($this->ours->get("products/{$product}")->json('data.variants'), 'id');
    stocked($this->ours, $product, '3', '500', data: ['variant_id' => $black]);
    stocked($this->ours, $product, '1', '500', data: ['variant_id' => $white]);
    $watch = publish($this->ours, ['variants' => [['variant_id' => $black, 'is_active' => true], ['variant_id' => $white, 'is_active' => true, 'price' => '3000']]], $product);
    $page = visitor("listings/{$watch['slug']}")->json('data');
    [$noir, $blanc] = array_column($page['variants'], 'id');

    // Sans variante choisie, l'article n'existe pas
    ($this->cart)([wants($watch)])->assertJsonCount(1, 'data.gone');
    order([wants($watch, 2, $noir), wants($watch, 1, $blanc)])->assertCreated()->assertJsonPath('data.0.total', '8400.000000');
    expect(array_column(visitor("listings/{$watch['slug']}")->json('data.variants'), 'left'))->toBe([1, null]);
    order([wants($watch, 1, $blanc)], ['expected_total' => '3400'])->assertStatus(409);
    order([wants($watch, 1, $noir)])->assertCreated();
});

test('trop de commandes en attente d un meme telephone sont refusees', function () {
    $watch = publish($this->ours);
    foreach (range(1, 5) as $i) {
        order([wants($watch)])->assertCreated();
    }
    order([wants($watch)], ['contact_phone' => '00213 661 22 33 44'])->assertStatus(409)->assertJsonPath('error.code', 'TOO_MANY_ORDERS');
    order([wants($watch)], ['contact_phone' => '0555 11 22 33'])->assertCreated();
});

test('une commande n existe que pour sa boutique, et pour les roles prevus', function () {
    $watch = publish($this->ours);
    $order = receivedOrder($this->ours, order([wants($watch)]));
    $theirs = Company::create('admin');
    openStore($theirs);

    $theirs->get("store/orders/{$order['id']}")->assertNotFound();
    setOrder($theirs, $order['id'], 'confirmed')->assertNotFound();
    $theirs->put("store/orders/{$order['id']}/parcel", [])->assertNotFound();
    expect($theirs->get('store/orders')->json('data'))->toBe([])->and($theirs->get('store/orders')->json('counts'))->toBe(['pending' => 0, 'open' => 0, 'done' => 0, 'to_collect' => 0, 'claims' => 0]);
    $this->ours->get('store/orders?group=pending')->assertJsonCount(1, 'data')->assertJsonPath('counts.pending', 1);
    foreach (['0661223344', '+213661223344', 'haddad', $order['number']] as $text) {
        $this->ours->get('store/orders?search=' . urlencode($text))->assertJsonCount(1, 'data');
    }

    $this->ours->get("store/orders/{$order['id']}", 'accountant')->assertOk();
    setOrder($this->ours, $order['id'], 'confirmed', as: 'accountant')->assertForbidden();
    $this->ours->get('store/orders/pas-un-identifiant')->assertNotFound();

    // Meme hors de tout filtre, la base ne montre rien a un visiteur
    app()->forgetInstance('current_workspace_id');
    CurrentWorkspace::enterMarket();
    expect(DB::table('market_orders')->count() + DB::table('market_order_items')->count() + DB::table('market_order_events')->count())->toBe(0);
    app()->forgetInstance('market_visitor');
});

test('les membres concernes sont prevenus, par e-mail aussi, sans etre inondes', function () {
    $watch = publish($this->ours);
    $first = order([wants($watch)], ['contact_email' => 'amina@example.test', 'contact_name' => 'Visitez mon site http://exemple.test']);
    order([wants($watch)])->assertCreated();

    expect(Notice::withoutGlobalScopes()->where('type', 'market_order_received')->where('user_id', $this->ours->members['staff']->id)->count())->toBe(2)
        ->and(Notice::withoutGlobalScopes()->where('type', 'market_order_received')->where('user_id', $this->ours->members['accountant']->id)->count())->toBe(0);
    foreach (['owner', 'manager', 'staff'] as $role) {
        Notification::assertSentToTimes($this->ours->members[$role], MarketOrdersWaiting::class, 1);
    }
    Notification::assertNotSentTo($this->ours->members['accountant'], MarketOrdersWaiting::class);
    // La seconde part avec la tache planifiee, dix minutes apres la premiere
    $this->travel(11)->minutes();
    $this->artisan('market:orders')->assertSuccessful();
    $this->artisan('market:orders')->assertSuccessful();
    Notification::assertSentToTimes($this->ours->members['owner'], MarketOrdersWaiting::class, 2);

    // L'e-mail de l'acheteur ne reprend rien de ce qu'un inconnu a ecrit
    Notification::assertSentOnDemand(MarketOrderUpdate::class, function (MarketOrderUpdate $mail, array $channels, object $to) use ($first) {
        $body = (string) $mail->toMail($to)->render();

        return $mail->kind === 'placed' && str_contains($body, $first->json('data.0.number')) && str_contains($body, '#' . $first->json('data.0.key')) && !str_contains($body, 'exemple.test');
    });
    $id = receivedOrder($this->ours, $first)['id'];
    setOrder($this->ours, $id, 'refused', ['reason' => 'Rupture chez le fournisseur'])->assertOk();
    Notification::assertSentOnDemand(MarketOrderUpdate::class, fn (MarketOrderUpdate $mail, array $channels, object $to) => $mail->kind === 'refused' && str_contains((string) $mail->toMail($to)->render(), 'Rupture chez le fournisseur'));
});

test('chaque e-mail de commande existe dans les trois langues', function () {
    $facts = ['number' => 'CM-AAAA-BBBB', 'store' => 'Boutique', 'total' => '2900.000000', 'reason' => 'Motif', 'phone' => '0550', 'address' => 'Alger', 'carrier' => 'X', 'tracking' => 'Y', 'fulfilment' => 'delivery', 'url' => 'http://app.test', 'reply_to' => null];

    foreach (['fr', 'en', 'ar'] as $locale) {
        app()->setLocale($locale);
        foreach (['placed', 'confirmed', 'refused', 'ready', 'shipped', 'cancelled', 'expired'] as $kind) {
            foreach (['delivery', 'pickup'] as $fulfilment) {
                $mail = (new MarketOrderUpdate($kind, [...$facts, 'fulfilment' => $fulfilment]))->toMail((object) []);
                $text = implode("\n", [$mail->subject, ...$mail->introLines, $mail->actionText, ...$mail->outroLines]);
                expect($text)->not->toContain('mail.market')->not->toMatch('/:[a-z_]+/')->toContain('CM-AAAA-BBBB');
            }
        }
        $waiting = (new MarketOrdersWaiting($this->ours->workspace, ['CM-AAAA-BBBB', 'CM-CCCC-DDDD']))->toMail($this->ours->members['owner']);
        expect(implode("\n", [$waiting->subject, ...$waiting->introLines]))->toContain('CM-CCCC-DDDD')->not->toContain('mail.market')->not->toContain('|');
    }
});
