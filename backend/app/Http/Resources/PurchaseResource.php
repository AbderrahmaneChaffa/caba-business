<?php

namespace App\Http\Resources;

use App\Models\Purchase;
use App\Services\ExchangeRateService;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Purchase */
class PurchaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            'next_statuses' => Purchase::TRANSITIONS[$this->status],
            'is_editable' => $this->isEditable(),
            'payment_status' => $this->paymentStatus(),
            'trip_id' => $this->trip_id,
            'trip' => $this->whenLoaded('trip', fn () => $this->trip?->only(['id', 'code', 'name'])),
            'supplier_id' => $this->supplier_id,
            'supplier' => $this->whenLoaded('supplier', fn () => $this->supplier->only(['id', 'code', 'name'])),
            'supplier_invoice_number' => $this->supplier_invoice_number,
            'order_date' => $this->order_date->toDateString(),
            'expected_date' => $this->expected_date?->toDateString(),
            'received_date' => $this->received_date?->toDateString(),
            'currency_id' => $this->currency_id,
            'currency' => new CurrencyResource($this->whenLoaded('currency')),
            'exchange_rate' => $this->exchange_rate,
            'rate_origin' => $this->rate_origin,
            'subtotal' => $this->subtotal,
            'discount_amount' => $this->discount_amount,
            'tax_amount' => $this->tax_amount,
            'shipping_cost' => $this->shipping_cost,
            'other_charges' => $this->other_charges,
            'total_amount' => $this->total_amount,
            'total_amount_dzd' => $this->total_amount_dzd,
            'paid_amount' => $this->paid_amount,
            'paid_amount_dzd' => $this->paid_amount_dzd,
            'balance_due' => $this->balance_due,
            'balance_due_dzd' => $this->balance_due_dzd,
            // Ce que les paiements ont coute de plus, ou de moins, qu'au taux de l'achat
            'exchange_gap_dzd' => (string) BigDecimal::of($this->paid_amount_dzd)
                ->minus(BigDecimal::of($this->paid_amount)->multipliedBy($this->exchange_rate))
                ->toScale(ExchangeRateService::AMOUNT_SCALE, RoundingMode::HalfEven),
            'items' => PurchaseItemResource::collection($this->whenLoaded('items')),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($payment) => [
                'id' => $payment->id,
                'payment_date' => $payment->payment_date->toDateString(),
                'method' => new PaymentMethodResource($payment->method),
                'currency' => new CurrencyResource($payment->currency),
                'amount' => $payment->amount,
                'exchange_rate' => $payment->exchange_rate,
                'amount_dzd' => $payment->amount_dzd,
                'settled_amount' => $payment->settled_amount,
                'reference' => $payment->reference,
                'notes' => $payment->notes,
                'created_by' => $payment->createdBy?->name,
                'cancelled_at' => $payment->cancelled_at,
                'cancelled_by' => $payment->cancelledBy?->name,
                'cancel_reason' => $payment->cancel_reason,
            ])),
            'notes' => $this->notes,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy?->name),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'cancelled_at' => $this->cancelled_at,
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy?->name),
            'cancel_reason' => $this->cancel_reason,
        ];
    }
}
