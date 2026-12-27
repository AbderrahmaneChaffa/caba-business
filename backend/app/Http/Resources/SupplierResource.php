<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Supplier */
class SupplierResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'trade_name' => $this->trade_name,
            'country' => $this->country,
            'city' => $this->city,
            'address' => $this->address,
            'phone' => $this->phone,
            'email' => $this->email,
            'website' => $this->website,
            'tax_id' => $this->tax_id,
            'payment_terms' => $this->payment_terms,
            'preferred_currency_id' => $this->preferred_currency_id,
            'preferred_currency' => new CurrencyResource($this->whenLoaded('preferredCurrency')),
            'credit_limit' => $this->credit_limit,
            'notes' => $this->notes,
            'is_active' => $this->is_active,
            'contacts' => $this->whenLoaded('contacts', fn () => $this->contacts->map->only([
                'id', 'name', 'position', 'phone', 'mobile', 'whatsapp', 'email', 'is_primary', 'notes',
            ])),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
