<?php

namespace App\Http\Resources;

use App\Services\ExchangeRateService;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Un produit et ce qu'il en reste, lu par StockReport::levels.
 *
 * @mixin \App\Models\Product
 */
class StockLevelResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $owned = BigDecimal::of($this->on_hand)->plus($this->in_transit);
        $value = BigDecimal::of($this->stock_value)->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven);
        $total = BigDecimal::of($this->total_on_hand);

        return [
            'product' => [
                ...$this->only(['id', 'code', 'name', 'name_fr', 'name_ar', 'is_active']),
                'category' => $this->category?->name,
                'base_unit' => new UnitResource($this->baseUnit),
                'packagings' => $this->packagings->map(fn ($packaging) => [
                    'unit_id' => $packaging->unit_id, 'unit' => new UnitResource($packaging->unit), 'quantity' => $packaging->quantity,
                ]),
            ],
            'on_hand' => $this->on_hand,
            'reserved' => $this->reserved,
            'in_transit' => $this->in_transit,
            'min_stock_level' => $this->min_stock_level,
            'state' => match (true) {
                $total->isZero() => 'out',
                $this->is_active && BigDecimal::of($this->min_stock_level)->isPositive() && $total->isLessThanOrEqualTo($this->min_stock_level) => 'low',
                default => 'ok',
            },
            $this->mergeWhen($request->user()->seesCosts(), fn () => [
                'value_dzd' => (string) $value,
                'average_cost_dzd' => $owned->isZero() ? null : (string) $value->dividedBy($owned, ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            ]),
        ];
    }
}
