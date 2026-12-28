<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\MarketOrderEvent;
use App\Models\MarketOrderItem;

/**
 * Commande vue par son acheteur. Ni client, ni vente, ni depot, ni nom d'un membre de la boutique. A appeler
 * dans l'espace de la commande (OrderAccess::inside).
 */
final class PublicOrder
{
    /** @return array<string, mixed> */
    public static function page(MarketOrder $order): array
    {
        $order->load(['store', 'items.listing.images', 'events', 'sale']);
        $store = $order->store;

        return [
            ...self::summary($order),
            ...$order->only([
                'contact_name', 'contact_phone', 'contact_email', 'commune', 'address', 'note', 'wilaya',
                'subtotal', 'delivery_fee', 'payment_method', 'carrier', 'tracking_number', 'status_reason', 'expires_at',
            ]),
            'paid_amount' => $order->sale?->paid_amount ?? '0',
            'can_cancel' => $order->status === 'pending',
            'store' => [
                ...$store->only(['slug', 'name', 'phone', 'whatsapp', 'email', 'wilaya', 'commune', 'address', 'pickup_note', 'is_open', 'legal_name', 'registry_number']),
                'logo' => PublicImages::urls($store->logo),
            ],
            'items' => $order->items->map(fn (MarketOrderItem $item) => [
                ...$item->only(['title', 'unit_names', 'quantity', 'unit_price', 'line_total']),
                'variant' => $item->variant_name,
                // Lien et photo : seulement si l'annonce est encore publiee
                'slug' => $item->listing?->is_live && $store->is_open ? $item->listing->slug : null,
                'image' => $item->listing?->is_live ? $item->listing->images->first()?->card() : null,
            ]),
            'events' => $order->events->map(fn (MarketOrderEvent $event) => ['status' => $event->to_status, 'actor' => $event->actor, 'at' => $event->created_at]),
        ];
    }

    /** @return array<string, mixed> */
    public static function summary(MarketOrder $order): array
    {
        return [
            ...$order->only(['number', 'status', 'fulfilment', 'total', 'created_at']),
            'payment_status' => $order->paymentState(),
        ];
    }
}
