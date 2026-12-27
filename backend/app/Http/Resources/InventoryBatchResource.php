<?php

namespace App\Http\Resources;

use App\Services\ExchangeRateService;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\InventoryBatch */
class InventoryBatchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $purchase = ($this->purchaseItem ?? $this->originPurchaseItem)?->purchase;

        return [
            'id' => $this->id,
            'warehouse' => $this->warehouse->only(['id', 'code', 'name']),
            'product_id' => $this->product_id,
            'variant' => $this->variant?->only(['id', 'code', 'name']),
            'purchase' => $purchase ? [...$purchase->only(['id', 'code']), 'supplier' => $purchase->supplier->name] : null,
            'adjustment' => $this->adjustment?->only(['id', 'code', 'reason']),
            'received_date' => $this->received_date->toDateString(),
            'quantity_received' => $this->quantity_received,
            'quantity_remaining' => $this->quantity_remaining,
            'status' => $this->status,
            $this->mergeWhen($request->user()->seesCosts(), fn () => [
                'unit_cost_dzd' => $this->unit_cost,
                'value_dzd' => (string) BigDecimal::of($this->quantity_remaining)->multipliedBy($this->unit_cost)->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            ]),
        ];
    }
}
