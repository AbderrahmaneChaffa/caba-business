<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Currency;
use App\Models\Product;
use App\Models\Unit;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Prix d'achat par conditionnement et par unite de base, avant toute depense de voyage.
 */
class PurchasePriceCalculator
{
    public function __construct(
        private readonly UnitConverter $units,
        private readonly ExchangeRateService $rates,
    ) {
    }

    /**
     * 10 cartons de 40 pieces pour 100 EUR : 400 pieces, 10 EUR le carton, 0,25 EUR la piece.
     *
     * @return array<string, mixed>
     */
    public function preview(Product $product, string $quantity, Unit $unit, string $total, Currency $currency, string $date): array
    {
        $baseQuantity = $this->units->toBase($product, $quantity, $unit);

        if ($baseQuantity->isZero()) {
            throw new ApiException(422, 'FRACTIONAL_QUANTITY', 'This quantity is too small.');
        }

        // Chaque prix part du total exact, jamais d'un prix deja arrondi
        $prices = fn (BigDecimal $amount) => [
            'total' => (string) $this->rates->amount($amount),
            'per_unit' => (string) $amount->dividedBy($quantity, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            'per_base_unit' => (string) $amount->dividedBy($baseQuantity, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
        ];

        $amount = BigDecimal::of($total);
        $rate = $currency->is_base ? null : $this->rates->applicable($currency, $date);

        return [
            'quantity' => $quantity,
            'base_quantity' => (string) $baseQuantity,
            'currency' => $currency->code,
            'prices' => $prices($amount),
            // Sans taux connu a cette date, aucun montant en dinars n'est invente
            'base_currency' => $this->rates->base()->code,
            'prices_in_base' => $currency->is_base || $rate
                ? $prices($amount->multipliedBy($rate->rate ?? 1))
                : null,
            'rate' => $rate,
        ];
    }
}
