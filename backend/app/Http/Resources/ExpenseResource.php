<?php

namespace App\Http\Resources;

use App\Models\ExpenseAllocation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Expense */
class ExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            'trip_id' => $this->trip_id,
            'trip' => $this->whenLoaded('trip', fn () => $this->trip?->only(['id', 'code', 'name'])),
            'purchase_id' => $this->purchase_id,
            'purchase' => $this->whenLoaded('purchase', fn () => $this->purchase?->only(['id', 'code'])),
            'expense_category_id' => $this->expense_category_id,
            'category' => new ExpenseCategoryResource($this->whenLoaded('category')),
            'vendor' => $this->vendor,
            'vendor_invoice_number' => $this->vendor_invoice_number,
            'expense_date' => $this->expense_date->toDateString(),
            'currency_id' => $this->currency_id,
            'currency' => new CurrencyResource($this->whenLoaded('currency')),
            'amount' => $this->amount,
            'exchange_rate' => $this->exchange_rate,
            'rate_origin' => $this->rate_origin,
            'amount_dzd' => $this->amount_dzd,
            'is_estimated' => $this->is_estimated,
            'allocation_type' => $this->allocation_type,
            'allocation_issue' => $this->allocation_issue,
            'manual_parts' => $this->allocation_rules,
            'allocations' => $this->whenLoaded('allocations', fn () => $this->allocations
                ->sortBy(fn (ExpenseAllocation $part) => [$part->item->purchase->order_date, $part->item->purchase->code, $part->item->sort_order])
                ->map(fn (ExpenseAllocation $part) => [
                    ...ExpensePart::describe($part->item),
                    'basis' => $part->basis,
                    'amount_dzd' => $part->allocated_amount,
                    'percentage' => $part->allocation_percentage,
                ])->values()),
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'approved_at' => $this->approved_at,
            'approved_by' => $this->whenLoaded('approvedBy', fn () => $this->approvedBy?->name),
            'rejected_at' => $this->rejected_at,
            'rejected_by' => $this->whenLoaded('rejectedBy', fn () => $this->rejectedBy?->name),
            'rejection_reason' => $this->rejection_reason,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy?->name),
            'cancel_reason' => $this->cancel_reason,
        ];
    }
}
