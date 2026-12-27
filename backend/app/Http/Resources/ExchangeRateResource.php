<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\ExchangeRate */
class ExchangeRateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'currency' => new CurrencyResource($this->whenLoaded('fromCurrency')),
            'rate_type' => $this->rate_type,
            'rate' => $this->rate,
            'rate_date' => $this->rate_date->toDateString(),
            'source' => $this->source,
            // Un taux tire d'une operation disparait avec elle, il ne se supprime pas seul
            'from_operation' => $this->source_id !== null,
            'trip' => $this->whenLoaded('trip', fn () => $this->trip?->only(['id', 'code', 'name'])),
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
        ];
    }
}
