<?php

namespace App\Market;

use App\Models\MarketOrder;
use App\Models\Sale;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\Auth;

/**
 * Une commande remise devient « remboursee » quand sa vente est entierement rendue et que l'argent recu a ete
 * restitue ; elle redevient « livree » si ce retour ou ce remboursement est annule. Appele par SaleService,
 * qui tient deja le verrou de la vente.
 */
class OrderRefunds
{
    public function __construct(private readonly OrderJournal $journal)
    {
    }

    public function follow(Sale $sale): void
    {
        $order = MarketOrder::where('sale_id', $sale->id)->whereIn('status', ['delivered', 'refunded'])->lockForUpdate()->first();

        if (!$order || $order->status === $status = $this->isRefunded($sale) ? 'refunded' : 'delivered') {
            return;
        }
        $before = $order->status;
        $order->update(['status' => $status]);
        $this->journal->write($order, $before, 'merchant', Auth::user());
    }

    private function isRefunded(Sale $sale): bool
    {
        return BigDecimal::of($sale->balance_due)->isZero()
            && $sale->payments()->valid()->where('type', 'refund')->exists()
            && !$sale->items()->whereColumn('quantity_returned', '<', 'quantity_base')->exists();
    }
}
