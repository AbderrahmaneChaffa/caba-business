<?php

namespace App\Market;

use App\Exceptions\ApiException;
use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\MarketCheckout;
use App\Models\MarketOrder;
use App\Models\MarketOrderItem;
use App\Models\Store;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Notifier;
use App\Services\StockLedger;
use App\Support\CurrentWorkspace;
use Brick\Math\BigDecimal;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Enregistre un panier : une commande par boutique, toutes ou aucune, une seule fois.
 *
 * Le panier est relu sous le verrou de ses produits. Un prix, un tarif ou une quantite qui a change depuis que
 * l'acheteur l'a vu arrete tout : il doit d'abord voir le nouveau total.
 */
class Checkout
{
    private const CONTACT = ['contact_name', 'contact_phone', 'contact_email', 'wilaya', 'commune', 'address', 'note', 'locale'];

    public function __construct(
        private readonly Cart $cart,
        private readonly StockLedger $ledger,
        private readonly ListingStock $stock,
        private readonly OrderJournal $journal,
        private readonly Notifier $notifier,
        private readonly OrderMails $mails,
    ) {
    }

    /**
     * @param  array<string, mixed>  $data  coordonnees, « lines », « fulfilments », « expected_total »
     * @return Collection<int, MarketOrder>
     */
    public function place(string $key, array $data, ?User $buyer): Collection
    {
        $lines = Cart::merge($data['lines']);
        $fingerprint = hash('sha256', json_encode([$buyer?->id, Arr::sortRecursive([...$data, 'lines' => $lines])], JSON_THROW_ON_ERROR));

        [$orders, $isNew] = DB::transaction(function () use ($key, $fingerprint, $data, $lines, $buyer) {
            // Un double envoi attend ici la fin du premier, puis rend les memes commandes
            $checkout = new MarketCheckout(['id' => (string) Str::uuid(), 'key' => Str::lower($key), 'fingerprint' => $fingerprint]);
            if (MarketCheckout::insertOrIgnore([...$checkout->getAttributes(), 'created_at' => now()]) === 0) {
                return [$this->known($key, $fingerprint), false];
            }

            return [$this->create($checkout, $data, $lines, $buyer), true];
        }, 3);

        if ($isNew) {
            $orders->each(fn (MarketOrder $order) => OrderAccess::inside($order, fn () => $this->mails->placed($order)));
        }

        return $orders;
    }

    /** @return Collection<int, MarketOrder> */
    private function known(string $key, string $fingerprint): Collection
    {
        $checkout = MarketCheckout::where('key', Str::lower($key))->firstOrFail();

        if (!hash_equals($checkout->fingerprint, $fingerprint)) {
            throw new ApiException(409, 'ALREADY_RECORDED', 'This order has already been recorded with different content.');
        }

        return CurrentWorkspace::everywhere(fn () => MarketOrder::withoutGlobalScope('workspace')->where('checkout_id', $checkout->id)->orderBy('number')->get());
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<array{listing_id: string, variant_id: string|null, quantity: int}>  $lines
     * @return Collection<int, MarketOrder>
     */
    private function create(MarketCheckout $checkout, array $data, array $lines, ?User $buyer): Collection
    {
        // Portee du visiteur : ce qui n'est plus en vente n'apparait pas
        $places = Listing::live()->findMany(array_column($lines, 'listing_id'))->pluck('workspace_id', 'id');
        if ($places->count() < count(array_unique(array_column($lines, 'listing_id')))) {
            $this->changed();
        }
        $workspaces = CurrentWorkspace::everywhere(fn () => Workspace::with('currentSubscription.plan')->findMany($places->unique())->keyBy('id'));
        $total = BigDecimal::zero();
        $orders = collect();

        // Toujours dans le meme ordre : deux paniers qui visent les memes boutiques se suivent, sans se bloquer
        foreach ($places->unique()->sort() as $id) {
            $mine = array_values(array_filter($lines, fn (array $line) => $places[$line['listing_id']] === $id));
            $basket = CurrentWorkspace::within($workspaces[$id], function () use ($mine, $data) {
                $products = Listing::findMany(array_column($mine, 'listing_id'))->pluck('product_id');
                $this->ledger->lock($products);
                $this->stock->refresh($products);
                ['baskets' => $baskets, 'gone' => $gone] = $this->cart->read($mine, $data['wilaya'] ?? null, $data['fulfilments'] ?? []);

                return $gone || !$baskets[0]->isReady() ? $this->changed() : $baskets[0];
            });
            $total = $total->plus($basket->total());
            $orders->push(CurrentWorkspace::within($workspaces[$id], fn () => $this->order($checkout, $basket, $data, $buyer)));
        }

        return $total->isEqualTo($data['expected_total']) ? $orders : $this->changed();
    }

    /** @param  array<string, mixed>  $data */
    private function order(MarketCheckout $checkout, Basket $basket, array $data, ?User $buyer): MarketOrder
    {
        $isDelivery = $basket->fulfilment === 'delivery';
        if ($isDelivery && blank($data['address'] ?? null)) {
            throw ValidationException::withMessages(['address' => __('validation.required', ['attribute' => __('validation.attributes.address')])]);
        }
        $phone = Phone::key($data['contact_phone']);
        $this->refuseTooMany($basket->store, $phone);

        $order = MarketOrder::create([
            ...Arr::only($data, self::CONTACT),
            // Un retrait n'a pas besoin de savoir ou habite l'acheteur
            ...($isDelivery ? [] : ['wilaya' => null, 'commune' => null, 'address' => null]),
            'number' => OrderAccess::newNumber(),
            'store_id' => $basket->store->id, 'checkout_id' => $checkout->id, 'user_id' => $buyer?->id,
            'warehouse_id' => $this->stock->warehouse($basket->lines[0]['listing']),
            'phone_key' => $phone, 'fulfilment' => $basket->fulfilment, 'payment_method' => $basket->paymentMethod(),
            'subtotal' => (string) $basket->subtotal, 'delivery_fee' => (string) $basket->deliveryFee, 'total' => (string) $basket->total(),
            'platform_fee' => (string) PlatformFee::on($basket),
            'expires_at' => now()->addHours(SystemSetting::current()['market_order_hours']),
        ]);

        foreach ($basket->lines as $position => $line) {
            $this->item($order, $line, $position);
        }
        $this->stock->refresh(array_map(fn (array $line) => $line['listing']->product_id, $basket->lines));
        $this->journal->write($order, null, 'customer', $buyer);
        $this->notifier->tell($order->workspace_id, 'market_order_received', [
            'order_id' => $order->id, 'number' => $order->number, 'total' => $order->total, 'count' => count($basket->lines),
        ]);

        return $order;
    }

    /** @param  array<string, mixed>  $line */
    private function item(MarketOrder $order, array $line, int $position): void
    {
        ['listing' => $listing, 'variant' => $variant, 'quantity' => $quantity] = $line;
        $limited = $variant ?? $listing;

        MarketOrderItem::create([
            'order_id' => $order->id, 'listing_id' => $listing->id, 'product_id' => $listing->product_id, 'variant_id' => $variant?->variant_id, 'unit_id' => $listing->unit_id,
            'title' => $listing->title, 'variant_name' => $variant?->name, 'unit_names' => $listing->unit_names,
            'quantity' => $quantity, 'quantity_base' => (string) BigDecimal::of($listing->unit_quantity)->multipliedBy($quantity),
            'unit_price' => $line['price'], 'line_total' => (string) $line['total'],
            'is_limited' => $limited->quantity_left !== null, 'position' => $position,
        ]);
        if ($limited->quantity_left !== null) {
            ($variant ? ListingVariant::class : Listing::class)::whereKey($limited->id)->toBase()->decrement('quantity_left', $quantity);
        }
    }

    private function refuseTooMany(Store $store, string $phone): void
    {
        if (MarketOrder::pending()->where('store_id', $store->id)->where('phone_key', $phone)->count() >= config('market.pending_per_phone')) {
            throw new ApiException(409, 'TOO_MANY_ORDERS', 'This phone number already has several orders waiting for this store.', ['store' => $store->name]);
        }
    }

    private function changed(): never
    {
        throw new ApiException(409, 'CART_CHANGED', 'A price or a quantity has changed. Check your cart again.');
    }
}
