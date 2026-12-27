<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Product;
use App\Models\Unit;
use Brick\Math\BigDecimal;
use Brick\Math\BigRational;
use Brick\Math\RoundingMode;

/**
 * Quantites d'un produit exprimees dans son unite de base.
 */
class UnitConverter
{
    public const SCALE = 6;

    /**
     * Combien d'unites de base contient une unite, dans l'ordre : unite de base, conditionnement
     * defini sur le produit (1 carton = 40 pieces), rapport fixe entre deux unites de meme nature
     * (1 douzaine = 12 pieces, 1 kg = 1000 g). Null si rien ne permet de le savoir.
     */
    public function factor(Product $product, Unit $unit): ?BigRational
    {
        $base = $product->baseUnit;

        if ($unit->is($base)) {
            return BigRational::one();
        }

        if ($packaging = $product->packagings->firstWhere('unit_id', $unit->id)) {
            return BigRational::of($packaging->quantity);
        }

        if ($unit->type === $base->type && $unit->base_factor !== null && $base->base_factor !== null) {
            return BigRational::of($unit->base_factor)->dividedBy($base->base_factor);
        }

        return null;
    }

    public function toBase(Product $product, string $quantity, Unit $unit): BigDecimal
    {
        $factor = $this->factor($product, $unit)
            ?? throw new ApiException(422, 'PACKAGING_REQUIRED', "Define how many {$product->baseUnit->symbol} one {$unit->symbol} of this product contains.");

        $exact = $factor->multipliedBy($quantity);
        $rounded = $exact->toScale($product->baseUnit->type === 'count' ? 0 : self::SCALE, RoundingMode::HalfEven);

        // Une piece ne se partage pas : 0,3 carton de 25 pieces est une erreur de saisie, pas 7 ou 8 pieces
        if ($product->baseUnit->type === 'count' && !$exact->isEqualTo($rounded)) {
            throw new ApiException(422, 'FRACTIONAL_QUANTITY', 'This quantity does not give a whole number of pieces.');
        }

        return $rounded->toScale(self::SCALE);
    }
}
