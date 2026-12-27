<?php

namespace App\Http\Resources;

use App\Models\Trip;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Trip */
class TripResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'description' => $this->description,
            'status' => $this->status,
            'next_statuses' => Trip::TRANSITIONS[$this->status],
            'departure_date' => $this->departure_date?->toDateString(),
            'return_date' => $this->return_date?->toDateString(),
            'departure_city' => $this->departure_city,
            'destination_city' => $this->destination_city,
            'destination_country' => $this->destination_country,
            'currency_id' => $this->currency_id,
            'currency' => new CurrencyResource($this->whenLoaded('currency')),
            'budget_amount' => $this->budget_amount,
            'budgets' => $this->whenLoaded('budgets', fn () => $this->budgets->map(fn ($budget) => [
                'expense_category_id' => $budget->expense_category_id,
                'category' => new ExpenseCategoryResource($budget->category),
                'budgeted_amount' => $budget->budgeted_amount,
                'notes' => $budget->notes,
            ])),
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
