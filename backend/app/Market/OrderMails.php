<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\Notice;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use App\Notifications\MarketOrdersWaiting;
use App\Notifications\MarketOrderUpdate;
use App\Support\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;

/**
 * E-mails des commandes. Ils partent apres l'enregistrement et passent par la file : une panne du courrier ne
 * defait jamais une commande.
 */
class OrderMails
{
    /** Un commercant qui recoit vingt commandes d'affilee n'a pas besoin de vingt e-mails. */
    private const PAUSE_MINUTES = 10;

    /** L'acheteur n'a rien a faire pendant la preparation, et tient deja une commande livree. */
    private const BUYER_STATUSES = ['confirmed', 'refused', 'ready', 'shipped', 'cancelled'];

    public function placed(MarketOrder $order): void
    {
        $this->toBuyer($order, 'placed');
        rescue(fn () => $this->toMerchant($order->workspace_id));
    }

    /** @param  'merchant'|'system'  $by */
    public function changed(MarketOrder $order, string $by): void
    {
        // « Prete » n'interesse que l'acheteur qui vient la chercher
        if (!in_array($order->status, self::BUYER_STATUSES, true) || ($order->status === 'ready' && $order->fulfilment !== 'pickup')) {
            return;
        }
        $this->toBuyer($order, $by === 'system' ? 'expired' : $order->status);
    }

    /** @param  'claim_reply'|'claim_closed'  $kind */
    public function claim(MarketOrder $order, string $kind): void
    {
        $this->toBuyer($order, $kind);
    }

    /** Nouvelles commandes que personne n'a encore annoncees par e-mail aux membres qui le souhaitent. */
    public function toMerchant(string $workspaceId): void
    {
        CurrentWorkspace::everywhere(function () use ($workspaceId) {
            $notices = fn () => Notice::withoutGlobalScope('workspace')->where('workspace_id', $workspaceId)->where('type', 'market_order_received')->where('by_email', true);

            foreach ($notices()->whereNull('emailed_at')->where('created_at', '>', now()->subDays(2))->get()->groupBy('user_id') as $userId => $new) {
                if ($notices()->where('user_id', $userId)->where('emailed_at', '>', now()->subMinutes(self::PAUSE_MINUTES))->exists()) {
                    continue; // la tache planifiee enverra la suite
                }
                $member = WorkspaceMember::with(['user', 'role'])->where('workspace_id', $workspaceId)->where('user_id', $userId)->where('status', 'active')->first();
                // Deux commandes simultanees : une seule marque ces lignes, et envoie
                $isMine = Notice::withoutGlobalScope('workspace')->whereKey($new->modelKeys())->whereNull('emailed_at')->update(['emailed_at' => now()]) > 0;

                if ($isMine && $member?->user->hasMailbox() && in_array('market_order_received', Notice::eventsFor($member->role), true)) {
                    $member->user->notify(new MarketOrdersWaiting(Workspace::findOrFail($workspaceId), $new->pluck('data.number')->all()));
                }
            }
        });
    }

    private function toBuyer(MarketOrder $order, string $kind): void
    {
        if (!$order->contact_email || !User::isRealMailbox($order->contact_email)) {
            return;
        }
        $store = $order->store;
        rescue(fn () => Notification::route('mail', $order->contact_email)->notify((new MarketOrderUpdate($kind, [
            'number' => $order->number, 'store' => $store->name, 'total' => $order->total, 'reason' => $order->status_reason,
            'phone' => $store->phone, 'address' => $store->address, 'carrier' => $order->carrier, 'tracking' => $order->tracking_number,
            'fulfilment' => $order->fulfilment, 'url' => OrderAccess::url($order), 'reply_to' => $store->email,
        ]))->locale($order->locale)));
    }
}
