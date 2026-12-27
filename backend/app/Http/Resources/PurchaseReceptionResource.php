<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\PurchaseReception */
class PurchaseReceptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'received_date' => $this->received_date->toDateString(),
            'warehouse' => $this->warehouse->only(['id', 'code', 'name']),
            'items' => $this->items->map(fn ($line) => [
                'purchase_item_id' => $line->purchase_item_id,
                // Une ligne peut avoir ete retiree de l'achat apres l'annulation de sa reception
                'product' => $line->item ? [...$line->item->product->only(['id', 'code', 'name']), 'base_unit' => new UnitResource($line->item->product->baseUnit)] : null,
                'variant' => $line->item?->variant?->only(['id', 'code', 'name']),
                'quantity' => $line->quantity,
                'quantity_missing' => $line->quantity_missing,
            ]),
            'notes' => $this->notes,
            'created_by' => $this->createdBy?->name,
            'created_at' => $this->created_at,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->cancelledBy?->name,
            'cancel_reason' => $this->cancel_reason,
        ];
    }
}
