<?php

namespace App\Http\Resources;

use App\Services\ExchangeRateService;
use App\Support\Margin;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\SaleItem */
class SaleItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'sale' => $this->whenLoaded('sale', fn () => [
                ...$this->sale->only(['id', 'code']), 'sale_date' => $this->sale->sale_date->toDateString(), 'customer' => $this->sale->customer?->only(['id', 'name']),
            ]),
            'product_id' => $this->product_id,
            'product' => new ProductResource($this->whenLoaded('product')),
            'variant_id' => $this->variant_id,
            'variant' => $this->whenLoaded('variant', fn () => $this->variant?->only(['id', 'code', 'name'])),
            'unit_id' => $this->unit_id,
            'unit' => new UnitResource($this->whenLoaded('unit')),
            'quantity' => $this->quantity,
            'quantity_base' => $this->quantity_base,
            'quantity_returned' => $this->quantity_returned,
            'unit_price' => $this->unit_price,
            'price_basis' => $this->price_basis,
            'discount_percentage' => $this->discount_percentage,
            'discount_amount' => $this->discount_amount,
            'line_total' => $this->line_total,
            // Prix obtenu par unite de base, remise de ligne comprise
            'price_per_base_unit' => (string) BigDecimal::of($this->line_total)->dividedBy($this->quantity_base, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            // Fige a la confirmation, retours non deduits ; reserve aux roles qui voient les couts
            $this->mergeWhen($this->total_cost !== null && $request->user()->seesCosts(), fn () => [
                'unit_cost_dzd' => $this->unit_cost,
                'total_cost_dzd' => $this->total_cost,
                ...Margin::of($this->revenue, $this->total_cost),
                'lots' => $this->whenLoaded('batches', fn () => $this->batches->map(fn ($part) => [
                    'quantity' => $part->quantity,
                    'unit_cost_dzd' => $part->unit_cost,
                    'purchase' => $part->purchaseItem?->purchase->only(['id', 'code']),
                ])),
            ]),
            'notes' => $this->notes,
        ];
    }
}
