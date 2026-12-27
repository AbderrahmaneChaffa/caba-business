<?php

namespace App\Http\Resources;

use App\Models\PurchaseItem;

/** Ligne d'achat qui porte une part de depense, telle qu'un tableau de repartition la presente. */
final class ExpensePart
{
    /** @return array<string, mixed> */
    public static function describe(PurchaseItem $item): array
    {
        return [
            'purchase_item_id' => $item->id,
            'purchase' => $item->purchase->only(['id', 'code']),
            'product' => $item->product->only(['id', 'name', 'name_fr', 'name_ar']),
            'variant' => $item->variant?->name,
            'quantity_base' => $item->quantity_base,
            'base_unit' => $item->product->baseUnit?->symbol,
        ];
    }
}
