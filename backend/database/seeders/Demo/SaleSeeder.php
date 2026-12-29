<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;

/**
 * Clients, puis ventes jour par jour : les professionnels prennent des lots au depot, les particuliers quelques
 * pieces a la boutique. Chaque vente ne prend que ce qui est la ce jour-la.
 */
final class SaleSeeder
{
    /** Derniere vente d'un jour ou elle devient un cas particulier. */
    private const CANCELLED = [201, 118, 43];

    private const DRAFTS = [6, 3, 1];

    /** jours => [motif, note] : une piece de la premiere ligne revient le surlendemain */
    private const RETURNS = [
        284 => ['defective', 'Couture défaite'], 190 => ['wrong_item', 'Mauvaise référence livrée'], 99 => ['defective', 'Ne s’allume pas'],
        57 => ['changed_mind', 'Invendu repris'], 19 => ['defective', 'Taille mal étiquetée'],
    ];

    private DemoWorld $world;

    private DemoData $data;

    public function run(DemoWorld $world, DemoData $data): void
    {
        [$this->world, $this->data] = [$world, $data];

        $world->on(330, '09:45', fn () => $world->api->put('invoice-settings', [
            'legal_name' => 'Caba Store Oran (entreprise fictive)', 'activity' => 'Importation, vente en gros et au détail', 'address' => '1, rue de la Démonstration', 'city' => 'Oran',
            'phone' => '0550 00 01 00', 'email' => 'facturation@demo.caba.test', 'registry' => 'RC-FICTIF-3100', 'tax_id' => 'NIF-FICTIF-3100', 'stats_id' => 'NIS-FICTIF-3100',
            'footer' => "Document de démonstration, sans valeur.\nMarchandise échangeable sous 7 jours avec la facture.",
        ]));
        foreach ($data->customers['professionals'] as [$name, $city, $phone, $limit, $since]) {
            $this->customer($since + 1, ['name' => $name, 'city' => $city, 'phone' => $phone, 'credit_limit' => $limit]);
        }
        foreach ($data->customers['people'] as [$name, $city, $phone, $since]) {
            $this->customer($since + 1, ['name' => $name, 'city' => $city, 'phone' => $phone]);
        }

        foreach (range(305, 0) as $day) {
            // Vendredi : repos
            if (CarbonImmutable::parse($world->day($day))->isFriday()) {
                continue;
            }
            // L'activite grandit avec l'entreprise
            $rhythm = $day > 200 ? 0 : ($day > 60 ? 6 : 14);
            if ($world->chance(30 + $rhythm)) {
                $world->on($day, $world->between(9, 12) . ':' . $world->between(10, 55), fn () => $this->wholesale($day));
            }
            if ($world->chance(38 + $rhythm)) {
                $world->on($day, $world->between(14, 18) . ':' . $world->between(10, 55), fn () => $this->retail($day));
            }
        }
        foreach ([...self::CANCELLED, ...self::DRAFTS, ...array_keys(self::RETURNS)] as $day) {
            $world->on($day, '13:20', fn () => $this->wholesale($day));
        }
    }

    /** @param  array<string, string>  $customer */
    private function customer(int $day, array $customer): void
    {
        $this->world->on($day, '09:05', function () use ($customer): void {
            $this->world->ids[$customer['name']] = $this->world->api->post('customers', $customer, 'staff')['id'];
        });
    }

    private function wholesale(int $day): void
    {
        $world = $this->world;
        [$name, , , , , $isLate] = $world->pick(array_values(array_filter($this->data->customers['professionals'], fn (array $customer) => $customer[4] > $day)) ?: [$this->data->customers['professionals'][0]]);
        $items = $this->basket('DEPOT', $world->between(2, 5), 10, fn (int $available) => max(5, intdiv($available * $world->between(14, 34), 100)));
        if (!$items || !isset($world->ids[$name])) {
            return;
        }
        $isDraft = in_array($day, self::DRAFTS, true);
        $isCancelled = in_array($day, self::CANCELLED, true);
        $discount = $world->chance(25) ? (string) (500 * $world->between(1, 5)) : '0';
        $due = $world->pick([15, 30, 30, 45]);
        $sale = $world->api->post('sales', [
            'customer_id' => $world->id($name), 'warehouse_id' => $world->id('DEPOT'), 'sale_date' => $world->today(), 'due_date' => $world->day($day - $due),
            'status' => $isDraft ? 'draft' : 'confirmed', 'discount_amount' => $discount, 'items' => array_map(fn (array $item) => [...$item['line'], 'unit_price' => (string) $item['wholesale']], $items),
        ], $world->chance(60) ? 'staff' : 'manager');

        if ($isCancelled) {
            $world->on($day - 1, '09:20', fn () => $world->api->put("sales/{$sale['id']}/status", ['status' => 'cancelled', 'reason' => 'Le client a renoncé avant la livraison'], 'manager'));
        } elseif (!$isDraft) {
            $isInvoiced = $world->chance(60) || isset(self::RETURNS[$day]);
            if ($isInvoiced) {
                $world->api->post('invoices', ['sale_id' => $sale['id'], 'invoice_date' => $world->today()], 'manager');
            }
            $this->settle($sale, $day, $due, $isLate);
            if (isset(self::RETURNS[$day])) {
                $world->on($day - 2, '11:15', fn () => $this->takeBack($sale, ...self::RETURNS[$day]));
            }
        }
    }

    /**
     * Comptant, en deux fois, ou a l'echeance. Un mauvais payeur ne verse que l'acompte.
     *
     * @param  array<string, mixed>  $sale
     */
    private function settle(array $sale, int $day, int $due, bool $isLate): void
    {
        $world = $this->world;
        $way = $isLate ? 'deposit' : $world->pick(['cash', 'cash', 'cash', 'deposit', 'deposit', 'credit']);
        if ($way !== 'credit') {
            $part = $way === 'cash' ? 100 : $world->pick([30, 40, 50, 60]);
            $this->pay($sale, $part === 100 ? null : (string) BigDecimal::of($sale['total_amount'])->multipliedBy($part)->dividedBy(10000, 0, RoundingMode::Down)->multipliedBy(100), 'manager');
        }
        if ($way !== 'cash' && !($isLate && $day < 130)) {
            $world->on($day - $due + $world->between(-3, 8), $world->between(10, 16) . ':25', fn () => $this->pay($sale, null, 'accountant'));
        }
    }

    /** @param  array<string, mixed>  $sale */
    private function pay(array $sale, ?string $amount, string $as): void
    {
        $due = $this->world->api->get("sales/{$sale['id']}")['balance_due'];
        if (BigDecimal::of($due)->isPositive()) {
            $this->world->api->post("sales/{$sale['id']}/payments", [
                'payment_method_id' => $this->world->id($this->world->pick(['Cash', 'Cash', 'Bank Transfer'])), 'amount' => $amount ?? $due, 'payment_date' => $this->world->today(),
            ], $as);
        }
    }

    /** @param  array<string, mixed>  $sale */
    private function takeBack(array $sale, string $reason, string $notes): void
    {
        $world = $this->world;
        $sale = $world->api->get("sales/{$sale['id']}");
        $return = $world->api->post("sales/{$sale['id']}/returns", [
            'return_date' => $world->today(), 'reason' => $reason, 'notes' => $notes,
            'items' => [['sale_item_id' => $sale['items'][0]['id'], 'quantity' => '1', 'restock' => $reason !== 'defective']],
        ], 'manager');
        $world->api->post('invoices', ['sale_return_id' => $return['returns'][0]['id'] ?? $return['id'], 'invoice_date' => $world->today()], 'accountant');
    }

    private function retail(int $day): void
    {
        $world = $this->world;
        $items = $this->basket('SHOP', $world->between(1, 3), 1, fn (int $available) => min($available, $world->pick([1, 1, 1, 2, 2, 3])));
        if (!$items) {
            return;
        }
        // Un passant sur trois laisse son nom
        $people = array_values(array_filter($this->data->customers['people'], fn (array $customer) => $customer[3] > $day && isset($world->ids[$customer[0]])));
        $customer = $people && $world->chance(65) ? $world->id($world->pick($people)[0]) : null;
        $lines = array_map(fn (array $item) => [...$item['line'], 'unit_price' => (string) $item['retail']], $items);
        $total = array_sum(array_map(fn (array $item) => $item['retail'] * (int) $item['line']['quantity'], $items));

        $world->api->post('sales', [
            'customer_id' => $customer, 'warehouse_id' => $world->id('SHOP'), 'sale_date' => $world->today(), 'status' => 'confirmed', 'items' => $lines,
            'payment' => ['payment_method_id' => $world->id($world->pick(['Cash', 'Cash', 'Cash', 'CIB (Carte Interbancaire)', 'Edahabia'])), 'amount' => (string) $total],
        ], 'staff');
    }

    /**
     * Quelques articles presents dans ce depot.
     *
     * @param  callable(int): int  $quantity
     * @return list<array{line: array<string, mixed>, wholesale: int, retail: int}>
     */
    private function basket(string $place, int $count, int $minimum, callable $quantity): array
    {
        $world = $this->world;
        $stock = $world->stock($world->id($place));
        $present = [];
        foreach ($this->data->products as $code => [, , , , , , , $wholesale, $retail, , $variants]) {
            foreach (isset($world->ids[$code]) ? ($variants ?: [null]) : [] as $variant) {
                $variantId = $variant ? $world->id("{$code} {$variant}") : null;
                $available = $stock[DemoWorld::article($world->id($code), $variantId)] ?? 0;
                if ($available >= $minimum) {
                    $present[] = [$world->id($code), $variantId, $available, $wholesale, $retail];
                }
            }
        }

        return array_map(fn (array $item) => [
            'line' => ['product_id' => $item[0], 'variant_id' => $item[1], 'unit_id' => $world->id('pcs'), 'quantity' => (string) $quantity($item[2])], 'wholesale' => $item[3], 'retail' => $item[4],
        ], array_slice($world->random->shuffleArray($present), 0, $count));
    }
}
