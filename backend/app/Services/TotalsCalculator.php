<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Validation\ValidationException;

/**
 * Totaux d'un achat ou d'une vente (FINANCIAL_BUSINESS_RULES, section 2).
 *
 *   ligne       = quantite x prix - remise de ligne
 *   sous-total  = somme des lignes
 *   total       = sous-total - remise globale + frais et taxe factures par le fournisseur
 *   total DZD   = total x taux de l'achat
 *
 * La remise globale et les frais sont repartis entre les lignes selon leur valeur : la somme des lignes
 * egale exactement le total, dans la devise de l'achat comme en dinars.
 */
class TotalsCalculator
{
    private const LIMIT = '1000000000000';

    /**
     * @param  list<array<string, mixed>>  $items  quantity, quantity_base, unit_price, price_basis, discount_percentage, discount_amount
     * @param  array{discount_amount: mixed, tax_amount: mixed, shipping_cost: mixed, other_charges: mixed}  $charges
     * @return array{items: list<array<string, mixed>>, totals: array<string, string>}
     */
    public function calculate(array $items, array $charges, string $rate): array
    {
        $charges = array_map(fn (mixed $amount) => $this->round(BigDecimal::of($amount ?? 0)), $charges);
        $lines = array_map($this->line(...), $items, array_keys($items));
        $values = array_column($lines, 'line_total');
        $quantities = array_column($items, 'quantity_base');

        $subtotal = array_reduce($values, fn (BigDecimal $sum, BigDecimal $value) => $sum->plus($value), BigDecimal::zero()->toScale(ExchangeRateService::AMOUNT_SCALE));
        $extra = $charges['tax_amount']->plus($charges['shipping_cost'])->plus($charges['other_charges'])->minus($charges['discount_amount']);
        $total = $subtotal->plus($extra);

        if ($charges['discount_amount']->isGreaterThan($subtotal)) {
            throw ValidationException::withMessages(['discount_amount' => __('validation.discount_too_large')]);
        }
        $totalDzd = $this->round($total->multipliedBy($rate));

        if ($totalDzd->isGreaterThanOrEqualTo(self::LIMIT) || $total->isGreaterThanOrEqualTo(self::LIMIT)) {
            throw ValidationException::withMessages(['items' => __('validation.amount_unrealistic')]);
        }

        // Un brouillon peut n'avoir encore aucune ligne
        $shares = $items ? Allocator::splitByValue($extra, $values, $quantities) : [];
        $full = array_map(fn (BigDecimal $value, BigDecimal $share) => $value->plus($share), $values, $shares);
        $dzd = $items ? Allocator::splitByValue($totalDzd, $full, $quantities) : [];

        return [
            'items' => array_map(fn (array $item, array $line, int $index) => [
                ...$item,
                ...array_map(strval(...), $line),
                'charges_share' => (string) $shares[$index],
                'line_total_dzd' => (string) $dzd[$index],
                'sort_order' => $index,
            ], $items, $lines, array_keys($items)),
            'totals' => array_map(strval(...), [
                ...$charges,
                'subtotal' => $subtotal,
                'total_amount' => $total,
                'total_amount_dzd' => $totalDzd,
            ]),
        ];
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array{discount_percentage: BigDecimal, discount_amount: BigDecimal, line_total: BigDecimal}
     */
    private function line(array $item, int $index): array
    {
        $price = BigDecimal::of($item['unit_price']);
        $gross = $this->round(match ($item['price_basis']) {
            'unit' => $price->multipliedBy($item['quantity']),
            'base' => $price->multipliedBy($item['quantity_base']),
            'total' => $price,
        });
        $percentage = BigDecimal::of($item['discount_percentage'] ?? 0);
        $discount = $percentage->isZero()
            ? $this->round(BigDecimal::of($item['discount_amount'] ?? 0))
            : $gross->multipliedBy($percentage)->dividedBy(100, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);

        if ($discount->isGreaterThan($gross)) {
            throw ValidationException::withMessages(["items.{$index}.discount_amount" => __('validation.discount_too_large')]);
        }

        return ['discount_percentage' => $percentage, 'discount_amount' => $discount, 'line_total' => $gross->minus($discount)];
    }

    private function round(BigDecimal $amount): BigDecimal
    {
        return $amount->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);
    }
}
