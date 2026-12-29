<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;
use Brick\Math\RoundingMode;

/** Achats, reglements aux fournisseurs et arrivees en depot. A la premiere arrivee d'un produit, son prix est fixe. */
final class PurchaseSeeder
{
    /** @var array<string, true> */
    private array $priced = [];

    public function run(DemoWorld $world, DemoData $data): void
    {
        foreach ($data->trade['purchases'] as $code => [, , $day, $currency, , , , , $payments, $arrivals, $state]) {
            $world->on($day, '14:00', fn () => $this->order($world, $data, $code));
            if ($state === 'cancelled') {
                $world->on($day - 2, '09:40', fn () => $world->api->put("purchases/{$world->id($code)}/status", ['status' => 'cancelled', 'reason' => 'Le fournisseur n’avait plus la couleur demandée'], 'manager'));
            }
            foreach ($payments as $index => [$paidOn, $share]) {
                $isLast = $index > 0 && $index === count($payments) - 1 || $share === 100;
                $world->on($paidOn, '16:30', fn () => $this->pay($world, $data, $code, $currency, $share, $isLast));
            }
            foreach ($arrivals as $index => [$arrivedOn, $share]) {
                $world->on($arrivedOn, '10:20', fn () => $this->receive($world, $data, $code, $share));
            }
        }
    }

    private function order(DemoWorld $world, DemoData $data, string $code): void
    {
        [$trip, $supplier, , $currency, $invoice, $shipping, $discount, , , $arrivals, $state] = $data->trade['purchases'][$code];

        $world->ids[$code] = $world->api->post('purchases', [
            'code' => $code, 'trip_id' => $trip ? $world->id($trip) : null, 'supplier_id' => $world->id($supplier), 'currency_id' => $world->id($currency),
            'order_date' => $world->today(), 'expected_date' => $arrivals ? $world->day(end($arrivals)[0]) : ($state ? null : $world->day(-24)),
            'supplier_invoice_number' => $invoice, 'status' => $state === 'draft' ? 'draft' : 'ordered', 'shipping_cost' => $shipping, 'discount_amount' => $discount,
            'items' => array_map(fn (array $line) => [
                'product_id' => $world->id($line['product']), 'variant_id' => $line['variant'] ? $world->id("{$line['product']} {$line['variant']}") : null,
                'unit_id' => $world->id($line['unit']), 'quantity' => (string) $line['quantity'], 'unit_price' => $line['price'], 'price_basis' => 'base',
            ], $data->lines($code)),
        ], $code === 'ACH-001' || $world->chance(40) ? 'manager' : 'staff')['id'];
    }

    private function pay(DemoWorld $world, DemoData $data, string $code, string $currency, int $share, bool $isLast): void
    {
        $amount = $isLast
            ? $world->api->get("purchases/{$world->id($code)}")['balance_due']
            : (string) $data->total($code)->multipliedBy($share)->dividedBy(100, 2, RoundingMode::HalfUp);

        $world->api->post("purchases/{$world->id($code)}/payments", [
            'payment_method_id' => $world->id($currency === 'EUR' && $world->chance(50) ? 'Bank Transfer' : 'Cash'), 'currency_id' => $world->id($currency),
            'amount' => $amount, 'payment_date' => $world->today(),
        ], 'accountant');
    }

    /** « 60 » : soixante pour cent des colis sont la. « 100 » : tout le reste est arrive. */
    private function receive(DemoWorld $world, DemoData $data, string $code, int $share): void
    {
        $path = "purchases/{$world->id($code)}";
        if ($share === 100) {
            $world->api->put("{$path}/status", ['status' => 'received', 'received_date' => $world->today()], 'staff');
        } else {
            $items = $world->api->get($path)['items'];
            $world->api->post("{$path}/receptions", [
                'received_date' => $world->today(), 'rest' => 'later', 'notes' => 'Une partie des colis arrive avec le conteneur suivant',
                'items' => array_map(fn (array $item) => ['purchase_item_id' => $item['id'], 'unit_id' => $item['unit_id'], 'quantity' => (string) max(1, intdiv((int) $item['quantity'] * $share, 100))], $items),
            ], 'staff');
        }

        foreach (array_unique(array_column($data->lines($code), 'product')) as $product) {
            if (!isset($this->priced[$product])) {
                $this->priced[$product] = true;
                $this->price($world, $data, $product);
            }
        }
    }

    /** Prix a la piece pour le particulier, au carton pour le grossiste. */
    private function price(DemoWorld $world, DemoData $data, string $product): void
    {
        [, , , , $perCarton, , , $wholesale, $retail] = $data->products[$product];
        $path = "products/{$world->id($product)}/prices";

        $world->api->put($path, [
            'unit_cost' => $world->api->get($path)['unit_cost_dzd'], 'margin' => '25', 'rounding' => 'nearest_50',
            'prices' => [['unit_id' => $world->id('pcs'), 'price' => (string) $retail], ['unit_id' => $world->id('ctn'), 'price' => (string) ($wholesale * $perCarton)]],
        ], 'manager');
    }
}
