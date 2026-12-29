<?php

namespace Database\Seeders\Demo;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/** Listes du dossier « data », et ce qui s'en deduit : total d'un achat, devises a emporter, budget d'un voyage. */
final class DemoData
{
    /** @var array<string, array<int, mixed>> */
    public readonly array $suppliers;

    /** @var array<string, array<int, mixed>> */
    public readonly array $products;

    /** @var array{rates: array<int, list<string>>, trips: array<string, array<int, mixed>>, purchases: array<string, array<int, mixed>>, overheads: list<array<int, mixed>>} */
    public readonly array $trade;

    /** @var array{professionals: list<array<int, mixed>>, people: list<array<int, mixed>>} */
    public readonly array $customers;

    /** @var array{store: array<string, mixed>, rates: array<int, list<mixed>>, listings: array<string, array<int, mixed>>, orders: list<array<int, mixed>>} */
    public readonly array $market;

    public function __construct()
    {
        foreach (['suppliers' => 'suppliers', 'products' => 'products', 'trade' => 'trips', 'customers' => 'customers', 'market' => 'market'] as $property => $file) {
            $this->{$property} = require __DIR__ . "/data/{$file}.php";
        }
    }

    /**
     * Lignes d'un achat, une par variante.
     *
     * @return list<array{product: string, variant: string|null, unit: string, quantity: int, pieces: int, price: string}>
     */
    public function lines(string $purchase): array
    {
        $lines = [];
        foreach ($this->trade['purchases'][$purchase][7] as [$product, $wanted, $price]) {
            foreach (is_array($wanted) ? $wanted : ['' => $wanted] as $variant => $quantity) {
                $lines[] = [
                    'product' => $product, 'variant' => (string) $variant ?: null, 'price' => $price, 'quantity' => $quantity,
                    'unit' => is_array($wanted) ? 'pcs' : 'ctn', 'pieces' => is_array($wanted) ? $quantity : $quantity * $this->products[$product][4],
                ];
            }
        }

        return $lines;
    }

    public function total(string $purchase): BigDecimal
    {
        [, , , , , $shipping, $discount] = $this->trade['purchases'][$purchase];

        return array_reduce($this->lines($purchase), fn (BigDecimal $sum, array $line) => $sum->plus(BigDecimal::of($line['price'])->multipliedBy($line['pieces'])), BigDecimal::of($shipping)->minus($discount));
    }

    /** Premier achat d'un produit : il y a tant de jours. */
    public function firstBought(string $product): int
    {
        return max(array_map(
            fn (array $purchase) => in_array($product, array_column($purchase[7], 0), true) ? $purchase[2] : 0,
            $this->trade['purchases'],
        ));
    }

    /** Le fournisseur est enregistre avant son premier achat, et avant le premier de ses produits. */
    public function firstSeen(string $supplier): int
    {
        $own = array_map(fn (array $purchase) => $purchase[1] === $supplier ? $purchase[2] : 0, $this->trade['purchases']);
        $products = array_map(fn (string $code) => $this->firstBought($code), array_keys(array_filter($this->products, fn (array $product) => $product[3] === $supplier)));

        return max(0, ...array_values($own), ...$products);
    }

    /**
     * Operations de change d'un voyage. La devise d'appoint s'achete avec la devise principale, qui en tient compte.
     *
     * @return list<array{paid: string, amount: string, received: string, quantity: string}>
     */
    public function exchanges(string $trip): array
    {
        [, , , , , $main, , $change, $expenses] = $this->trade['trips'][$trip];
        $need = array_fill_keys(array_keys($change), BigDecimal::zero());

        foreach ($this->trade['purchases'] as $code => $purchase) {
            if ($purchase[0] === $trip) {
                $need[$purchase[3]] = $need[$purchase[3]]->plus($this->total($code)->multipliedBy(array_sum(array_column($purchase[8], 1)))->dividedBy(100, 2, RoundingMode::HalfUp));
            }
        }
        foreach ($expenses as [, , , $currency, $amount]) {
            if (isset($need[$currency])) {
                $need[$currency] = $need[$currency]->plus($amount);
            }
        }

        $operations = [];
        foreach ($change as $currency => $terms) {
            if (is_array($terms)) {
                [$sold, $units] = $terms;
                $quantity = $this->roundUp($need[$currency]->multipliedBy('1.02')->plus(500), 100);
                $given = $quantity->dividedBy($units, 0, RoundingMode::Up);
                $need[$sold] = $need[$sold]->plus($given);
                $operations[] = ['paid' => $sold, 'amount' => (string) $given, 'received' => $currency, 'quantity' => (string) $quantity];
            }
        }
        // En deux fois : le second change, plus tard, coute un peu plus cher
        $all = $this->roundUp($need[$main]->multipliedBy('1.03'), 100);
        $first = $this->roundUp($all->multipliedBy('0.65'), 100);
        foreach ([[$first, $change[$main]], [$all->minus($first), (string) BigDecimal::of($change[$main])->plus('0.80')]] as [$quantity, $rate]) {
            $operations[] = ['paid' => 'DZD', 'amount' => (string) BigDecimal::of($rate)->multipliedBy($quantity), 'received' => $main, 'quantity' => (string) $quantity];
        }

        return $operations;
    }

    /** Valeur approchee en dinars, au taux du voyage : elle ne sert qu'a fixer un budget rond. */
    public function dinars(string $trip, string $currency, BigDecimal|string $amount): BigDecimal
    {
        $change = $this->trade['trips'][$trip][7];
        $rate = match (true) {
            $currency === 'DZD' => '1',
            is_array($change[$currency]) => BigDecimal::of($change[$change[$currency][0]])->dividedBy($change[$currency][1], 4, RoundingMode::HalfUp),
            default => $change[$currency],
        };

        return BigDecimal::of($amount)->multipliedBy($rate);
    }

    /**
     * Budget total et par categorie : ce que le voyage a coute, rapporte a la part du budget qu'il a consommee.
     *
     * @return array{string, array<string, string>}
     */
    public function budget(string $trip): array
    {
        [, , , , , , , , $expenses, $share] = $this->trade['trips'][$trip];
        $total = BigDecimal::zero();
        $categories = [];

        foreach ($expenses as [$category, , , $currency, $amount]) {
            $dinars = $this->dinars($trip, $currency, $amount);
            $categories[$category] = ($categories[$category] ?? BigDecimal::zero())->plus($dinars);
            $total = $total->plus($dinars);
        }
        foreach ($this->trade['purchases'] as $code => $purchase) {
            if ($purchase[0] === $trip && $purchase[10] !== 'cancelled') {
                $total = $total->plus($this->dinars($trip, $purchase[3], $this->total($code)));
            }
        }
        $round = fn (BigDecimal $amount, int $step) => (string) $this->roundUp($amount->multipliedBy(100)->dividedBy($share, 2, RoundingMode::HalfUp), $step);

        return [$round($total, 50000), array_map(fn (BigDecimal $amount) => $round($amount, 5000), $categories)];
    }

    private function roundUp(BigDecimal $amount, int $step): BigDecimal
    {
        return $amount->dividedBy($step, 0, RoundingMode::Up)->multipliedBy($step);
    }
}
