<?php

namespace App\Http\Resources;

use App\Models\InventoryBatch;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\InventoryTransfer */
class StockTransferResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            'from' => $this->from->only(['id', 'code', 'name']),
            'to' => $this->to->only(['id', 'code', 'name']),
            'transfer_date' => $this->transfer_date->toDateString(),
            'expected_date' => $this->expected_date?->toDateString(),
            'received_date' => $this->received_date?->toDateString(),
            'notes' => $this->notes,
            // Plusieurs lots d'un meme produit ne font qu'une ligne pour la personne
            'items' => $this->batches->groupBy(fn (InventoryBatch $batch) => "{$batch->product_id}/{$batch->variant_id}")->values()->map(fn ($batches) => [
                'product' => [...$batches[0]->product->only(['id', 'code', 'name']), 'base_unit' => new UnitResource($batches[0]->product->baseUnit)],
                'variant' => $batches[0]->variant?->only(['id', 'code', 'name']),
                'quantity' => (string) $batches->reduce(fn (BigDecimal $sum, InventoryBatch $batch) => $sum->plus($batch->quantity_received), BigDecimal::zero()),
            ]),
            'created_by' => $this->createdBy?->name,
            'received_by' => $this->receivedBy?->name,
            'cancelled_by' => $this->cancelledBy?->name,
            'cancelled_at' => $this->cancelled_at,
        ];
    }
}
