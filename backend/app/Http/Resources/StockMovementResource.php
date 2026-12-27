<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\StockMovement */
class StockMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            // Un retour se consulte sur la page de sa vente
            'source' => ['type' => $this->source_type, 'id' => $this->source?->sale_id ?? $this->source_id, 'code' => $this->source?->code],
            'moved_on' => $this->moved_on->toDateString(),
            'warehouse' => $this->warehouse->only(['id', 'code', 'name']),
            'product' => [...$this->product->only(['id', 'code', 'name', 'name_fr', 'name_ar']), 'base_unit' => new UnitResource($this->product->baseUnit)],
            'variant' => $this->variant?->only(['id', 'code', 'name']),
            'quantity' => $this->quantity,
            'quantity_after' => $this->quantity_after,
            'reason' => $this->reason,
            'created_by' => $this->createdBy?->name,
            'created_at' => $this->created_at,
            $this->mergeWhen($request->user()->seesCosts(), fn () => [
                'unit_cost_dzd' => $this->unit_cost,
                'total_cost_dzd' => $this->total_cost,
            ]),
        ];
    }
}
