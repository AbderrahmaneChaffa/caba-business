<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Prix de vente = cout / (1 - marge visee), toujours arrondi vers le haut pour ne jamais entamer la marge
 * (FINANCIAL_BUSINESS_RULES, section 7). 365,625 DZD a 30 % donnent 522,32, vendus 550.
 */
final class PriceCalculator
{
    /** Marges proposees, en pourcentage du prix de vente. */
    public const MARGINS = ['10', '20', '30', '40', '50'];

    /** « none » : au centime, la plus petite somme qui s'encaisse. */
    public const ROUNDINGS = ['nearest_50' => '50', 'nearest_10' => '10', 'nearest_100' => '100', 'none' => '0.01'];

    /** Prix exact, au millionieme superieur. */
    public static function exact(BigDecimal|string $cost, string $margin): BigDecimal
    {
        return BigDecimal::of($cost)->multipliedBy(100)->dividedBy(BigDecimal::of(100)->minus($margin), ExchangeRateService::AMOUNT_SCALE, RoundingMode::Up);
    }

    public static function round(BigDecimal $price, string $rounding): BigDecimal
    {
        $step = self::ROUNDINGS[$rounding];

        return $price->dividedBy($step, 0, RoundingMode::Up)->multipliedBy($step)->toScale(ExchangeRateService::AMOUNT_SCALE);
    }
}
