<?php

namespace App\Console\Commands;

use App\Market\OrderAccess;
use App\Market\OrderMails;
use App\Market\OrderService;
use App\Models\MarketOrder;
use App\Models\Notice;
use Illuminate\Console\Command;

class MarketOrders extends Command
{
    protected $signature = 'market:orders';

    protected $description = 'Annule les commandes Caba Market restees sans reponse, et envoie les e-mails de nouvelles commandes en attente';

    public function handle(OrderService $orders, OrderMails $mails): int
    {
        MarketOrder::withoutGlobalScope('workspace')->pending()->where('expires_at', '<=', now())->lazyById(100)
            ->each(fn (MarketOrder $order) => rescue(fn () => OrderAccess::inside($order, fn () => $orders->expire($order->id))));

        Notice::withoutGlobalScope('workspace')->where('type', 'market_order_received')->where('by_email', true)->whereNull('emailed_at')
            ->where('created_at', '>', now()->subDays(2))->distinct()->pluck('workspace_id')
            ->each(fn (string $workspace) => rescue(fn () => $mails->toMerchant($workspace)));

        return self::SUCCESS;
    }
}
