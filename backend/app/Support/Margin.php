<?php

namespace App\Support;

use App\Services\ExchangeRateService;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Deux pourcentages a ne pas confondre (FINANCIAL_BUSINESS_RULES, section 6) :
 * la marge rapporte le profit au prix de vente, le taux de marque applique (« markup ») le rapporte au cout.
 * Acheter 100 et vendre 150 donne 33,33 % de marge, et 50 % de plus que le cout.
 */
final class Margin
{
    /** @return array{gross_profit: string, margin_percentage: ?string, markup_percentage: ?string} */
    public static function of(BigDecimal|string $revenue, BigDecimal|string $cost): array
    {
        $profit = BigDecimal::of($revenue)->minus($cost);
        $percentage = fn (BigDecimal $base) => $base->isPositive()
            ? (string) $profit->multipliedBy(100)->dividedBy($base, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven)
            : null;

        return [
            'gross_profit' => (string) $profit->toScale(ExchangeRateService::AMOUNT_SCALE),
            'margin_percentage' => $percentage(BigDecimal::of($revenue)),
            'markup_percentage' => $percentage(BigDecimal::of($cost)),
        ];
    }
}
