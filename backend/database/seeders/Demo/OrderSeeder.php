<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoClient;
use App\Demo\DemoWorld;
use App\Market\Cart;
use App\Market\CaseService;
use App\Market\Checkout;
use App\Market\OrderAccess;
use App\Market\OrderService;
use App\Models\CustomerAddress;
use App\Models\MarketOrder;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Commandes en ligne, de l'achat jusqu'a leur fin. Elles passent par le meme panier et la meme prise de commande
 * que celles d'un visiteur : l'acceptation cree la vente et sort le stock, le refus rend les pieces.
 */
final class OrderSeeder
{
    /** Etapes d'une commande acceptee, dans l'ordre. */
    private const STEPS = ['confirmed', 'preparing', 'shipped', 'delivered'];

    public function __construct(private readonly Cart $cart, private readonly Checkout $checkout, private readonly OrderService $orders, private readonly CaseService $cases)
    {
    }

    public function run(DemoWorld $world, DemoData $data): void
    {
        foreach ($data->market['orders'] as $index => $order) {
            $world->on($order[0], $order[0] === 0 ? '00:20' : (9 + $index % 9) . ':' . (12 + $index), fn () => $this->order($world, $data, $order));
        }
        $world->on(51, '20:00', fn () => $this->addresses($world));
    }

    /** @param  array<int, mixed>  $wanted */
    private function order(DemoWorld $world, DemoData $data, array $wanted): void
    {
        [$day, $name, $phone, $wilaya, $commune, $address, $articles, $end, $isPickup] = $wanted;
        $isBuyer = $name === '*';
        $lines = array_values(array_filter(array_map(fn (array $article) => $this->line($world, $data, ...$article), $articles)));
        if (!$lines) {
            return;
        }

        CurrentWorkspace::enterMarket();
        try {
            $choices = ['wilaya' => $wilaya, 'fulfilments' => [$data->market['store']['slug'] => $isPickup ? 'pickup' : 'delivery']];
            ['baskets' => $baskets] = $this->cart->read(Cart::merge($lines), $wilaya, $choices['fulfilments']);
            $number = $this->checkout->place($world->uuid(), [
                ...$choices, 'lines' => $lines, 'contact_name' => $isBuyer ? $world->buyer->name : $name, 'contact_phone' => $phone, 'contact_email' => null,
                'commune' => $commune, 'address' => $address, 'note' => $day % 7 === 0 ? 'Appelez avant de passer, s’il vous plaît.' : null, 'locale' => 'fr', 'expected_total' => (string) $baskets[0]->total(),
            ], $isBuyer ? $world->buyer : null)->first()->id;
        } finally {
            DemoClient::forgetContext();
        }
        $this->follow($world, $number, $day, $end, $isPickup);
    }

    /** @return array{listing_id: string, variant_id: string|null, quantity: int}|null null si l'article manque ce jour-la */
    private function line(DemoWorld $world, DemoData $data, string $code, int $quantity): ?array
    {
        if (!isset($world->ids["annonce {$code}"])) {
            return null;
        }
        $stock = $world->stock($world->id('DEPOT'));
        $variants = array_map(fn (?string $variant) => $variant ? $world->id("{$code} {$variant}") : null, $data->products[$code][10] ?: [null]);
        $present = array_values(array_filter($variants, fn (?string $variantId) => ($stock[DemoWorld::article($world->id($code), $variantId)] ?? 0) >= $quantity));

        if (!$present) {
            return null;
        }
        $listing = $world->id("annonce {$code}");
        $chosen = $world->pick($present);

        // Le panier designe la variante de l'annonce, pas celle du produit
        return ['listing_id' => $listing, 'variant_id' => $chosen ? DB::table('listing_variants')->where('listing_id', $listing)->where('variant_id', $chosen)->value('id') : null, 'quantity' => $quantity];
    }

    private function follow(DemoWorld $world, string $id, int $day, string $end, bool $isPickup): void
    {
        $move = fn (string $status, array $more = []) => fn () => $world->api->put("store/orders/{$id}/status", ['status' => $status, ...$more], 'manager');

        if ($end === 'pending') {
            return;
        }
        if ($end === 'withdrawn') {
            $world->on($day, '20:40', fn () => $this->asBuyer($id, fn (MarketOrder $order) => $this->orders->cancelByBuyer($order->id, null)));

            return;
        }
        if ($end === 'refused') {
            $world->on($day, '19:10', $move('refused', ['reason' => 'Dernière pièce abîmée : nous préférons ne pas l’envoyer.']));

            return;
        }

        $steps = $isPickup ? ['confirmed', 'ready', 'delivered'] : self::STEPS;
        $last = in_array($end, $steps, true) ? array_search($end, $steps, true) : ($end === 'stopped' ? 0 : count($steps) - 1);
        foreach (array_slice($steps, 0, $last + 1) as $index => $status) {
            $more = match (true) {
                $status === 'shipped' => ['carrier' => 'Livreur de démonstration', 'tracking_number' => 'DEMO-' . (4100 + $day)],
                $status === 'delivered' && !in_array($end, ['delivered', 'claim'], true) => ['payment' => ['payment_method_id' => $world->id('Cash'), 'amount' => $this->total($world, $id)]],
                default => [],
            };
            // Acceptee le jour meme, preparee le lendemain, livree sous trois jours
            [$after, $time] = [[0, '19:30'], [1, '10:40'], [1, '16:10'], [3, '15:20']][$isPickup && $index === 2 ? 3 : $index];
            $world->on(max(0, $day - $after), $time, $move($status, $more));
        }

        match ($end) {
            'stopped' => $world->on($day - 1, '11:30', $move('cancelled', ['reason' => 'Le client ne répond pas au téléphone.'])),
            'refunded' => $world->on($day - 5, '17:00', fn () => $this->refund($world, $id)),
            'claim', 'settled' => $this->claim($world, $id, $day, $end === 'settled'),
            default => null,
        };
    }

    private function total(DemoWorld $world, string $id): string
    {
        return DB::table('market_orders')->where('id', $id)->value('total');
    }

    private function refund(DemoWorld $world, string $id): void
    {
        $sale = $world->api->get('sales/' . DB::table('market_orders')->where('id', $id)->value('sale_id'));
        $world->api->post("sales/{$sale['id']}/returns", [
            'return_date' => $world->today(), 'reason' => 'changed_mind', 'notes' => 'Retour de la commande en ligne, articles intacts',
            'items' => array_map(fn (array $item) => ['sale_item_id' => $item['id'], 'quantity' => (string) (int) $item['quantity']], $sale['items']),
            // La livraison a eu lieu : elle n'est pas rendue
            'refund' => ['payment_method_id' => $world->id('Cash'), 'amount' => DB::table('market_orders')->where('id', $id)->value('subtotal')],
        ], 'manager');
    }

    private function claim(DemoWorld $world, string $id, int $day, bool $isSettled): void
    {
        [$reason, $message, $answer] = $isSettled
            ? ['damaged', 'Une des deux batteries est arrivée avec le port USB enfoncé.', 'Désolés. Le livreur passe demain avec une batterie neuve et reprend l’autre.']
            : ['not_as_described', 'La montre s’affiche en anglais, je ne trouve pas le français dans les réglages.', 'Bonjour, ouvrez Réglages, puis Langue. Si le français n’y est pas, nous l’échangeons.'];

        $world->on($day - 5, '20:15', fn () => $this->asBuyer($id, fn (MarketOrder $order) => $this->cases->claim($order, $reason, $message, null)));
        $world->on($day - 6, '09:50', fn () => $world->api->post("store/orders/{$id}/claim/messages", ['message' => $answer], 'manager'));
        if ($isSettled) {
            $world->on($day - 8, '18:45', fn () => $this->asBuyer($id, function (MarketOrder $order): void {
                $this->cases->reply($order->claims()->firstOrFail(), 'buyer', 'Batterie échangée, merci pour la rapidité.', null);
                $this->cases->settle($order->claims()->firstOrFail());
            }));
        }
    }

    /** L'acheteur agit depuis son lien de suivi, comme un visiteur. */
    private function asBuyer(string $id, callable $work): void
    {
        $order = CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->findOrFail($id));
        OrderAccess::inside($order, fn () => $work($order));
        DemoClient::forgetContext();
    }

    private function addresses(DemoWorld $world): void
    {
        if (CustomerAddress::where('user_id', $world->buyer->id)->exists()) {
            return;
        }
        foreach ([['Maison', 'Bir El Djir', '8, résidence des Exemples', true], ['Bureau', 'Oran', '1, avenue des Exemples', false]] as [$label, $commune, $address, $isDefault]) {
            (new CustomerAddress)->forceFill([
                'user_id' => $world->buyer->id, 'label' => $label, 'contact_name' => $world->buyer->name, 'contact_phone' => '0550 00 30 04',
                'wilaya' => 31, 'commune' => $commune, 'address' => $address, 'is_default' => $isDefault,
            ])->save();
        }
    }
}
