<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use InvalidArgumentException;

/**
 * Partage exact d'un montant (FINANCIAL_BUSINESS_RULES, sections 3.2 et 3.3).
 *
 * La somme des parts egale toujours le montant, au millionieme pres. Le reste d'arrondi va a la plus
 * grande part, la premiere en cas d'egalite : le meme partage donne donc toujours le meme resultat.
 */
class Allocator
{
    /**
     * @template TKey of array-key
     *
     * @param  array<TKey, BigDecimal|string>  $weights  poids positifs ou nuls
     * @return array<TKey, BigDecimal>
     */
    public static function split(BigDecimal $amount, array $weights): array
    {
        $weights = array_map(fn (BigDecimal|string $weight) => BigDecimal::of($weight), $weights);
        $total = array_reduce($weights, fn (BigDecimal $sum, BigDecimal $weight) => $sum->plus($weight), BigDecimal::zero());

        if (!$total->isPositive() || array_filter($weights, fn (BigDecimal $weight) => $weight->isNegative())) {
            throw new InvalidArgumentException('Un partage demande des poids positifs, dont un au moins non nul.');
        }

        $parts = array_map(
            fn (BigDecimal $weight) => $amount->multipliedBy($weight)->dividedBy($total, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            $weights,
        );
        $rest = array_reduce($parts, fn (BigDecimal $left, BigDecimal $part) => $left->minus($part), $amount);

        $largest = array_key_first($weights);
        foreach ($weights as $key => $weight) {
            $largest = $weight->isGreaterThan($weights[$largest]) ? $key : $largest;
        }
        $parts[$largest] = $parts[$largest]->plus($rest);

        return $parts;
    }

    /**
     * Selon les valeurs, ou les quantites quand toutes les valeurs sont nulles (lot d'echantillons gratuits).
     *
     * @template TKey of array-key
     *
     * @param  array<TKey, BigDecimal|string>  $values
     * @param  array<TKey, BigDecimal|string>  $quantities
     * @return array<TKey, BigDecimal>
     */
    public static function splitByValue(BigDecimal $amount, array $values, array $quantities): array
    {
        $hasValue = array_filter($values, fn (BigDecimal|string $value) => !BigDecimal::of($value)->isZero());

        return self::split($amount, $hasValue ? $values : $quantities);
    }
}
