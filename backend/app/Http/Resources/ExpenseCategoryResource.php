<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\ExpenseCategory */
class ExpenseCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            // Repartition habituelle, a titre de conseil
            'allocation_type' => $this->allocation_type,
            'is_active' => $this->is_active,
            'is_shared' => $this->isShared(),
        ];
    }
}
