<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Unit */
class UnitResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'symbol' => $this->symbol,
            'type' => $this->type,
            // Null : le contenu depend du produit (carton, boite)
            'base_factor' => $this->base_factor,
            'is_active' => $this->is_active,
            'is_shared' => $this->isShared(),
        ];
    }
}
