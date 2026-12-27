<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Invoice */
class InvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'number' => $this->number,
            'status' => $this->status,
            'invoice_date' => $this->invoice_date->toDateString(),
            'language' => $this->language,
            'total_amount' => $this->total_amount,
            'customer' => $this->content['customer']['name'] ?? null,
            'sale' => $this->whenLoaded('sale', fn () => [
                ...$this->sale->only(['id', 'code', 'balance_due']),
                'payment_status' => $this->sale->status === 'confirmed' ? $this->sale->paymentStatus() : null,
                // Adresse proposee a l'envoi
                'customer_email' => $this->sale->customer?->email,
            ]),
            'original' => $this->whenLoaded('original', fn () => $this->original?->only(['id', 'number'])),
            'sent_at' => $this->sent_at,
            'sent_to' => $this->sent_to,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy?->name),
            'cancel_reason' => $this->cancel_reason,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
        ];
    }
}
