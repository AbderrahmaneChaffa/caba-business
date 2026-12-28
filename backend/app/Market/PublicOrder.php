<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\MarketOrderEvent;
use App\Models\MarketOrderItem;
use Illuminate\Database\Eloquent\Collection;

/**
 * Commande vue par son acheteur. Ni client, ni vente, ni depot, ni nom d'un membre de la boutique. A appeler
 * dans l'espace de la commande (OrderAccess::inside).
 */
final class PublicOrder
{
    /** Articles nommes dans une liste. */
    private const SHOWN = 3;

    /** @return array<string, mixed> */
    public static function page(MarketOrder $order): array
    {
        $order->load(['store', 'items.listing.images', 'events', 'sale', 'claims.messages']);
        $store = $order->store;

        return [
            ...self::summary($order),
            ...$order->only([
                'contact_name', 'contact_phone', 'contact_email', 'commune', 'address', 'note', 'wilaya',
                'subtotal', 'delivery_fee', 'payment_method', 'carrier', 'tracking_number', 'status_reason', 'expires_at',
            ]),
            'paid_amount' => $order->sale?->paid_amount ?? '0',
            'can_cancel' => $order->status === 'pending',
            'is_saved' => $order->user_id !== null, // dans le compte d'un acheteur
            'can_claim' => $order->isClaimable(),
            'claim' => $order->claims->first()?->thread(),
            'store' => [
                ...$store->only(['slug', 'name', 'phone', 'whatsapp', 'email', 'wilaya', 'commune', 'address', 'pickup_note', 'is_open', 'legal_name', 'registry_number']),
                'logo' => PublicImages::urls($store->logo),
            ],
            'items' => $order->items->map(fn (MarketOrderItem $item) => [
                ...$item->only(['title', 'unit_names', 'quantity', 'unit_price', 'line_total']),
                'variant' => $item->variant_name,
                // Lien et photo : seulement si l'annonce est encore publiee
                'slug' => $item->listing?->is_live && $store->is_open ? $item->listing->slug : null,
                'image' => self::image($item),
            ]),
            'events' => $order->events->map(fn (MarketOrderEvent $event) => ['status' => $event->to_status, 'actor' => $event->actor, 'at' => $event->created_at]),
        ];
    }

    /**
     * Liste d'un acheteur, a appeler hors de tout espace : chaque commande est completee dans le sien.
     *
     * @param  Collection<int, MarketOrder>  $orders
     * @return list<array<string, mixed>>
     */
    public static function cards(Collection $orders): array
    {
        $cards = [];
        foreach ($orders->groupBy('workspace_id') as $mine) {
            OrderAccess::inside($mine->first(), function () use ($mine, &$cards) {
                foreach ($mine->load(['store', 'sale', 'items.listing.images']) as $order) {
                    $cards[$order->id] = [
                        ...self::summary($order),
                        'key' => OrderAccess::key($order),
                        'store' => ['name' => $order->store->name, 'logo' => PublicImages::urls($order->store->logo)],
                        'items_count' => $order->items->count(),
                        'items' => $order->items->take(self::SHOWN)->map(fn (MarketOrderItem $item) => ['title' => $item->title, 'image' => self::image($item)]),
                    ];
                }
            });
        }

        return $orders->map(fn (MarketOrder $order) => $cards[$order->id])->values()->all();
    }

    /** Photo de l'annonce, tant qu'elle est publiee. */
    private static function image(MarketOrderItem $item): ?array
    {
        return $item->listing?->is_live ? $item->listing->images->first()?->card() : null;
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
