<?php

namespace App\Http\Resources;

use App\Services\ExchangeRateService;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\PurchaseItem */
class PurchaseItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $perUnit = fn (BigDecimal $amount) => (string) $amount->dividedBy($this->quantity_base, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);

        return [
            'id' => $this->id,
            'purchase_id' => $this->purchase_id,
            'product_id' => $this->product_id,
            'product' => new ProductResource($this->whenLoaded('product')),
            'variant_id' => $this->variant_id,
            'variant' => $this->whenLoaded('variant', fn () => $this->variant?->only(['id', 'code', 'name'])),
            'unit_id' => $this->unit_id,
            'unit' => new UnitResource($this->whenLoaded('unit')),
            'quantity' => $this->quantity,
            'quantity_base' => $this->quantity_base,
            'quantity_received' => $this->quantity_received,
            'quantity_missing' => $this->quantity_missing,
            'unit_price' => $this->unit_price,
            'price_basis' => $this->price_basis,
            'discount_percentage' => $this->discount_percentage,
            'discount_amount' => $this->discount_amount,
            'line_total' => $this->line_total,
            'charges_share' => $this->charges_share,
            'line_total_dzd' => $this->line_total_dzd,
            // Prix d'achat par unite de base, remises et frais du fournisseur compris, hors depenses de voyage
            'cost_per_base_unit' => $perUnit(BigDecimal::of($this->line_total)->plus($this->charges_share)),
            'cost_per_base_unit_dzd' => $perUnit(BigDecimal::of($this->line_total_dzd)),
            // Depenses comprises ; reserve aux roles qui voient les couts de revient
            'landed_cost_per_unit_dzd' => $this->when((bool) $request->user()?->seesCosts(), $this->landed_cost_per_unit_dzd),
            'notes' => $this->notes,
        ];
    }
}
