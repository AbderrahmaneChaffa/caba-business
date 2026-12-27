<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Product;
use App\Models\PurchaseItem;
use App\Models\SaleItem;
use App\Models\Unit;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Validation\ValidationException;

/**
 * Quantites des lignes d'un achat ou d'une vente, en unites de base. Une erreur se montre sur la ligne
 * concernee, pas en tete du formulaire.
 */
class LineQuantities
{
    public function __construct(private readonly UnitConverter $units)
    {
    }

    /**
     * Quantites en unites de base, avec le conditionnement du produit au moment de la saisie. Une ligne
     * inchangee garde sa quantite, meme si le conditionnement du produit a change depuis.
     *
     * @param  list<array<string, mixed>>  $items
     * @param  array<string, array<string, mixed>>  $current  lignes deja enregistrees, par identifiant
     * @return list<array<string, mixed>>
     */
    public function resolve(array $items, array $current): array
    {
        $products = Product::withTrashed()->with(['baseUnit', 'packagings', 'variants'])->findMany(array_column($items, 'product_id'))->keyBy('id');
        $units = Unit::findMany(array_column($items, 'unit_id'))->keyBy('id');

        foreach ($items as $index => &$item) {
            $product = $products[$item['product_id']];
            $item['price_basis'] ??= 'unit';

            if (isset($item['variant_id']) && !$product->variants()->withTrashed()->whereKey($item['variant_id'])->exists()) {
                throw ValidationException::withMessages(["items.{$index}.variant_id" => __('validation.exists', ['attribute' => __('validation.attributes.variant_id')])]);
            }

            $before = $current[$item['id'] ?? ''] ?? null;

            if ($before && $before['product_id'] === $item['product_id'] && $before['unit_id'] === $item['unit_id']
                && BigDecimal::of($item['quantity'])->isEqualTo($before['quantity'])) {
                $item['quantity_base'] = $before['quantity_base'];

                continue;
            }

            try {
                $item['quantity_base'] = (string) $this->units->toBase($product, (string) $item['quantity'], $units[$item['unit_id']]);
            } catch (ApiException $error) {
                $this->refuse($index, $error->errorCode === 'PACKAGING_REQUIRED' ? 'packaging_required' : 'fractional_quantity');
            }
            if (BigDecimal::of($item['quantity_base'])->isZero()) {
                $this->refuse($index, 'fractional_quantity');
            }
        }

        return $items;
    }

    /**
     * Une partie d'une ligne deja enregistree (reception, retour), dans l'unite de la ligne ou a la piece.
     * Le contenu du carton est celui de la ligne, meme si le produit a change de conditionnement depuis.
     *
     * @param  array{quantity: string, unit_id?: ?string}  $line
     * @param  string  $tooLarge  message si la quantite depasse « $maximum »
     */
    public function part(PurchaseItem|SaleItem $item, array $line, BigDecimal $maximum, int $index, string $tooLarge): BigDecimal
    {
        $quantity = BigDecimal::of($line['quantity']);

        if (($line['unit_id'] ?? $item->product->base_unit_id) === $item->unit_id) {
            $quantity = $quantity->toBigRational()->multipliedBy($item->quantity_base)->dividedBy($item->quantity)->toScale(UnitConverter::SCALE, RoundingMode::HalfEven);
        } elseif (isset($line['unit_id']) && $line['unit_id'] !== $item->product->base_unit_id) {
            throw ValidationException::withMessages(["items.{$index}.unit_id" => __('validation.exists', ['attribute' => __('validation.attributes.unit_id')])]);
        }
        if ($item->product->baseUnit->type === 'count' && $quantity->strippedOfTrailingZeros()->getScale() > 0) {
            $this->refuse($index, 'fractional_quantity');
        }
        if ($quantity->isGreaterThan($maximum)) {
            $this->refuse($index, $tooLarge, ['remaining' => $maximum->strippedOfTrailingZeros()]);
        }

        return $quantity->toScale(UnitConverter::SCALE);
    }

    /** @param  array<string, mixed>  $values */
    private function refuse(int $index, string $message, array $values = []): never
    {
        throw ValidationException::withMessages(["items.{$index}.quantity" => __("validation.{$message}", $values)]);
    }
}
