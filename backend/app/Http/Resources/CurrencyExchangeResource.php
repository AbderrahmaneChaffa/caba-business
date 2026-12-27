<?php

namespace App\Http\Resources;

use App\Services\ExchangeNotebook;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\CurrencyExchange */
class CurrencyExchangeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'trip_id' => $this->trip_id,
            'trip' => $this->whenLoaded('trip', fn () => $this->trip?->only(['id', 'code', 'name'])),
            'exchange_date' => $this->exchange_date->toDateString(),
            'paid_currency' => new CurrencyResource($this->whenLoaded('paidCurrency')),
            'paid_amount' => $this->paid_amount,
            'paid_rate' => $this->paid_rate,
            'amount_dzd' => $this->amount_dzd,
            'received_currency' => new CurrencyResource($this->whenLoaded('receivedCurrency')),
            'received_amount' => $this->received_amount,
            'effective_rate' => $this->effective_rate,
            'official_rate' => $this->official_rate,
            'cost' => app(ExchangeNotebook::class)->cost($this->resource),
            'provider' => $this->provider,
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy?->name),
            'cancel_reason' => $this->cancel_reason,
        ];
    }
}
