<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Customer */
class CustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...$this->only(['id', 'code', 'name', 'phone', 'email', 'address', 'city', 'tax_id', 'credit_limit', 'notes', 'is_active']),
            // Reste a payer sur toutes ses ventes ; negatif si l'entreprise lui doit de l'argent
            'balance' => $this->balance,
            'sales_total' => $this->sales_total,
            'sales_count' => $this->sales_count,
            'last_sale_date' => $this->last_sale_date,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
