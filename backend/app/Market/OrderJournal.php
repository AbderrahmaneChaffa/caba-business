<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\MarketOrderEvent;
use App\Models\User;

/** Trace de chaque changement d'etat, montree au commercant et, sans les noms, a l'acheteur. */
class OrderJournal
{
    /**
     * @param  string|null  $from  etat precedent ; la commande porte deja le nouveau
     * @param  'customer'|'merchant'|'system'  $actor
     */
    public function write(MarketOrder $order, ?string $from, string $actor, ?User $user = null, ?string $reason = null): void
    {
        MarketOrderEvent::create([
            'order_id' => $order->id, 'from_status' => $from, 'to_status' => $order->status, 'actor' => $actor, 'user_id' => $user?->id, 'reason' => $reason,
        ]);
    }
}
