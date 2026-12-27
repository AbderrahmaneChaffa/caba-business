<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\InventoryAdjustment */
class StockAdjustmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'type' => $this->type,
            'reason' => $this->reason,
            'adjustment_date' => $this->adjustment_date->toDateString(),
            'warehouse' => $this->warehouse->only(['id', 'code', 'name']),
            'product' => [...$this->product->only(['id', 'code', 'name']), 'base_unit' => new UnitResource($this->product->baseUnit)],
            'variant' => $this->variant?->only(['id', 'code', 'name']),
            'quantity' => $this->quantity,
            'counted_quantity' => $this->counted_quantity,
            'total_cost_dzd' => $this->when($request->user()->seesCosts(), $this->total_cost),
            'notes' => $this->notes,
            'created_by' => $this->createdBy?->name,
            'created_at' => $this->created_at,
        ];
    }
}
