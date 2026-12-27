<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Warehouse */
class WarehouseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...$this->only(['id', 'code', 'name', 'address', 'city', 'manager_name', 'manager_phone', 'is_default', 'is_active']),
            'products_count' => $this->products_count,
        ];
    }
}
