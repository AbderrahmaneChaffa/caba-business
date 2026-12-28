<?php

namespace App\Http\Resources;

use App\Models\MarketOrderEvent;
use App\Models\MarketOrderItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\MarketOrder */
class MarketOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...$this->only([
                'id', 'number', 'status', 'status_reason', 'expires_at', 'fulfilment', 'contact_name', 'contact_phone', 'contact_email',
                'wilaya', 'commune', 'address', 'note', 'payment_method', 'carrier', 'tracking_number', 'subtotal', 'delivery_fee', 'total', 'created_at',
            ]),
            'next_statuses' => $this->nextStatuses(),
            'payment_status' => $this->paymentState(),
            'items_count' => $this->whenCounted('items'),
            'sale' => $this->sale ? [...$this->sale->only(['id', 'code', 'status', 'paid_amount', 'balance_due'])] : null,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer?->only(['id', 'code', 'name'])),
            'warehouse' => $this->whenLoaded('warehouse', fn () => $this->warehouse?->only(['id', 'code', 'name'])),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (MarketOrderItem $item) => [
                ...$item->only(['id', 'listing_id', 'product_id', 'title', 'unit_names', 'quantity', 'quantity_base', 'unit_price', 'line_total']),
                'variant' => $item->variant_name,
                'product' => $item->product->only(['code', 'name']),
                'image' => $item->listing?->images->first()?->card(),
                'is_short' => (bool) $item->getAttribute('is_short'),
            ])),
            'has_open_claim' => $this->whenHas('open_claims_count', fn () => $this->open_claims_count > 0),
            'claim' => $this->whenLoaded('claims', fn () => $this->claims->first()?->thread()),
            'events' => $this->whenLoaded('events', fn () => $this->events->map(fn (MarketOrderEvent $event) => [
                'status' => $event->to_status, 'actor' => $event->actor, 'by' => $event->user?->name, 'reason' => $event->reason, 'at' => $event->created_at,
            ])),
        ];
    }
}
