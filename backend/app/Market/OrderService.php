<?php

namespace App\Market;

use App\Exceptions\ApiException;
use App\Models\Currency;
use App\Models\Customer;
use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\MarketOrder;
use App\Models\MarketOrderItem;
use App\Models\Sale;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CodeGenerator;
use App\Services\Notifier;
use App\Services\SaleService;
use App\Services\StockLedger;
use App\Services\UnitConverter;
use Brick\Math\BigDecimal;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Vie d'une commande dans l'espace de la boutique. Accepter enregistre une vente ordinaire : stock, cout, marge,
 * creance et facture suivent donc les memes regles que partout ailleurs.
 *
 * Verrous : la vente si elle existe, la commande, l'espace (codes), les produits, les annonces.
 */
class OrderService
{
    public function __construct(
        private readonly SaleService $sales,
        private readonly StockLedger $ledger,
        private readonly ListingStock $stock,
        private readonly UnitConverter $units,
        private readonly CodeGenerator $codes,
        private readonly OrderJournal $journal,
        private readonly Notifier $notifier,
        private readonly OrderMails $mails,
    ) {
    }

    /**
     * Decision du commercant.
     *
     * @param  array{status: string, reason?: ?string, carrier?: ?string, tracking_number?: ?string, payment?: ?array<string, mixed>}  $data
     */
    public function change(string $id, array $data, User $user): MarketOrder
    {
        return $this->step($id, function (MarketOrder $order, ?Sale $sale) use ($data, $user) {
            $status = $data['status'];
            if (!in_array($status, $order->nextStatuses(), true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', "An order cannot go from {$order->status} to {$status}.");
            }
            match ($status) {
                'confirmed' => $this->accept($order, $user),
                'refused' => $this->release($order, 'refused', $data['reason']),
                'cancelled' => $this->withdraw($order, $sale, $data['reason'], $user),
                default => $order->update(['status' => $status, ...($status === 'shipped' ? Arr::only($data, ['carrier', 'tracking_number']) : [])]),
            };
            if ($status === 'delivered' && ($data['payment'] ?? null)) {
                $this->sales->record($sale, ['payment_date' => $this->today(), ...$data['payment']], $user, 'payment.');
            }

            return ['merchant', $user, $data['reason'] ?? null];
        });
    }

    /** L'acheteur renonce : possible tant que le commercant n'a pas repondu. */
    public function cancelByBuyer(string $id, ?User $buyer): MarketOrder
    {
        return $this->step($id, function (MarketOrder $order) use ($buyer) {
            if ($order->status !== 'pending') {
                throw new ApiException(409, 'ORDER_ACCEPTED', 'The store has already answered: contact it to cancel this order.');
            }
            $this->release($order, 'cancelled', null);
            $this->tellMerchant($order, 'customer');

            return ['customer', $buyer, null];
        });
    }

    /** Aucune reponse dans le delai : les pieces redeviennent disponibles. Sans effet si elle a eu sa reponse entre-temps. */
    public function expire(string $id): MarketOrder
    {
        return $this->step($id, function (MarketOrder $order) {
            if ($order->status !== 'pending' || $order->expires_at->isFuture()) {
                return null;
            }
            $this->release($order, 'cancelled', null);
            $this->tellMerchant($order, 'system');

            return ['system', null, null];
        });
    }

    /**
     * Change l'etat sous verrou, l'ecrit au journal, puis previent l'acheteur.
     *
     * @param  Closure(MarketOrder, ?Sale): ?array{string, ?User, ?string}  $work  rend l'auteur et le motif, ou null si rien ne change
     */
    private function step(string $id, Closure $work): MarketOrder
    {
        [$order, $actor] = DB::transaction(function () use ($id, $work) {
            $saleId = MarketOrder::whereKey($id)->valueOrFail('sale_id');
            $sale = $saleId ? Sale::lockForUpdate()->findOrFail($saleId) : null;
            $order = MarketOrder::lockForUpdate()->findOrFail($id);

            // Acceptee pendant que cette demande attendait
            if ($order->sale_id !== $saleId) {
                throw new ApiException(409, 'ORDER_CHANGED', 'This order has just been changed. Read it again.');
            }
            $before = $order->status;
            if ($result = $work($order, $sale)) {
                [$actor, $user, $reason] = $result;
                $this->journal->write($order, $before, $actor, $user, $reason);
            }

            return [$order, $actor ?? null];
        }, 3);

        // L'acheteur sait deja ce qu'il vient de faire
        if ($actor && $actor !== 'customer') {
            $this->mails->changed($order, $actor);
        }

        return $order;
    }

    private function accept(MarketOrder $order, User $user): void
    {
        $items = $order->items()->with(['product.baseUnit', 'product.packagings', 'unit'])->get();
        $sale = $this->sales->save(null, [
            'source' => 'market',
            'customer_id' => $this->customer($order)->id,
            // Un depot ferme depuis n'expedie plus rien : le depot par defaut prend le relais
            'warehouse_id' => Warehouse::whereKey($order->warehouse_id)->where('is_active', true)->value('id'),
            'sale_date' => $this->today(),
            'currency_id' => Currency::where('code', 'DZD')->value('id'),
            'shipping_cost' => $order->delivery_fee,
            'notes' => "Caba Market {$order->number}",
            'items' => $items->map($this->line(...))->all(),
        ], $user, fn (Sale $sale, array $lines) => $sale->items()->createMany($lines));

        if (!BigDecimal::of($sale->total_amount)->isEqualTo($order->total)) {
            throw new LogicException("La vente de la commande {$order->number} n'a pas le meme total que la commande.");
        }
        // Avant la sortie de stock : la commande ne reserve plus, ses pieces sont libres pour sa propre vente
        $order->update(['status' => 'confirmed', 'sale_id' => $sale->id, 'customer_id' => $sale->customer_id, 'expires_at' => null]);
        $this->sales->changeStatus($sale->id, ['status' => 'confirmed'], $user, byOrder: true);
        $this->countSold($items, 1);
    }

    /**
     * Article vendu dans l'unite commandee. Si le contenu du carton a change depuis la commande, la quantite
     * reservee fait foi : la ligne passe a la piece, au meme montant.
     *
     * @return array<string, mixed>
     */
    private function line(MarketOrderItem $item): array
    {
        $isSame = $this->units->factor($item->product, $item->unit)?->multipliedBy($item->quantity)->isEqualTo($item->quantity_base);

        return [
            'product_id' => $item->product_id, 'variant_id' => $item->variant_id,
            ...($isSame
                ? ['unit_id' => $item->unit_id, 'quantity' => (string) $item->quantity, 'unit_price' => $item->unit_price]
                : ['unit_id' => $item->product->base_unit_id, 'quantity' => $item->quantity_base, 'unit_price' => $item->line_total, 'price_basis' => 'total']),
        ];
    }

    /** Client de l'espace, reconnu a son telephone. Une fiche existante n'est jamais modifiee par une commande. */
    private function customer(MarketOrder $order): Customer
    {
        $known = Customer::where('is_active', true)->whereRaw(Phone::sql('phone') . ' = ?', [$order->phone_key])->orderBy('created_at')->orderBy('id')->first();

        return $known ?? Customer::create([
            'code' => $this->codes->next(Customer::class, 'CLI'),
            'name' => $order->contact_name, 'phone' => $order->contact_phone, 'email' => $order->contact_email,
            'address' => $order->address, 'city' => $order->commune ?? Wilayas::name($order->wilaya),
        ]);
    }

    /** Fin d'une commande jamais acceptee : ce qu'elle reservait redevient disponible. */
    private function release(MarketOrder $order, string $status, ?string $reason): void
    {
        $order->update(['status' => $status, 'status_reason' => $reason, 'expires_at' => null]);
        $this->giveBackLimits($order);
    }

    /** Annulation apres accord : la vente est annulee, et ses pieces reviennent en stock a leur cout. */
    private function withdraw(MarketOrder $order, Sale $sale, string $reason, User $user): void
    {
        $this->sales->changeStatus($sale->id, ['status' => 'cancelled', 'reason' => $reason], $user, byOrder: true);
        $order->update(['status' => 'cancelled', 'status_reason' => $reason]);
        $this->countSold($order->items, -1);
        $this->giveBackLimits($order);
    }

    /** Quantite limitee en ligne : rendue a l'annonce, si elle est toujours limitee. */
    private function giveBackLimits(MarketOrder $order): void
    {
        $products = $order->items->pluck('product_id');
        $this->ledger->lock($products);

        foreach ($order->items->where('is_limited', true)->whereNotNull('listing_id') as $item) {
            $limited = $item->variant_id
                ? ListingVariant::where('listing_id', $item->listing_id)->where('variant_id', $item->variant_id)
                : Listing::whereKey($item->listing_id);
            $limited->whereNotNull('quantity_left')->toBase()->increment('quantity_left', $item->quantity);
        }
        $this->stock->refresh($products);
    }

    /** @param  iterable<MarketOrderItem>  $items  « Populaires » compte ce qui est vraiment vendu */
    private function countSold(iterable $items, int $sign): void
    {
        foreach ($items as $item) {
            Listing::whereKey($item->listing_id)->toBase()->update(['sold_count' => DB::raw('greatest(0, sold_count + ' . $sign * $item->quantity . ')')]);
        }
    }

    /** @param  'customer'|'system'  $by */
    private function tellMerchant(MarketOrder $order, string $by): void
    {
        $this->notifier->tell($order->workspace_id, 'market_order_cancelled', ['order_id' => $order->id, 'number' => $order->number, 'action' => $by]);
    }

    private function today(): string
    {
        return now(app('current_workspace')->timezone)->toDateString();
    }
}
