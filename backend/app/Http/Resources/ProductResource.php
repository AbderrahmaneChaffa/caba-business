<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Product */
class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'barcode' => $this->barcode,
            'name' => $this->name,
            'name_fr' => $this->name_fr,
            'name_ar' => $this->name_ar,
            'description' => $this->description,
            'origin_country' => $this->origin_country,
            'category_id' => $this->category_id,
            'category' => new CategoryResource($this->whenLoaded('category')),
            'supplier_id' => $this->supplier_id,
            'supplier' => $this->whenLoaded('supplier', fn () => $this->supplier?->only(['id', 'code', 'name', 'is_active'])),
            'base_unit_id' => $this->base_unit_id,
            'base_unit' => new UnitResource($this->whenLoaded('baseUnit')),
            'purchase_unit_id' => $this->purchase_unit_id,
            'sale_unit_id' => $this->sale_unit_id,
            'weight' => $this->weight,
            'volume' => $this->volume,
            'costing_method' => $this->costing_method,
            'min_stock_level' => $this->min_stock_level,
            'is_active' => $this->is_active,
            'is_sellable' => $this->is_sellable,
            'is_purchasable' => $this->is_purchasable,
            'track_inventory' => $this->track_inventory,
            'packagings' => $this->whenLoaded('packagings', fn () => $this->packagings->map(fn ($packaging) => [
                'unit_id' => $packaging->unit_id,
                'unit' => new UnitResource($packaging->unit),
                'quantity' => $packaging->quantity,
            ])),
            'variants' => $this->whenLoaded('variants', fn () => $this->variants->map->only([
                'id', 'code', 'barcode', 'name', 'is_active',
            ])),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
