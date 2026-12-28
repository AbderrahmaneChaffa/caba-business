<?php

namespace App\Market;

use App\Models\Listing;
use Brick\Math\BigDecimal;
use Illuminate\Support\Collection;

/**
 * Lit un panier. Le navigateur envoie des articles et des quantites ; prix, disponibilite et frais viennent d'ici.
 *
 * @phpstan-type Wanted array{listing_id: string, variant_id: string|null, quantity: int}
 */
class Cart
{
    /**
     * Le meme article demande deux fois ne fait qu'une ligne : sinon chacune semblerait disponible.
     *
     * @param  list<array{listing_id: string, variant_id?: string|null, quantity: int}>  $lines
     * @return list<Wanted>
     */
    public static function merge(array $lines): array
    {
        $merged = [];
        foreach ($lines as $line) {
            $key = $line['listing_id'] . ' ' . ($line['variant_id'] ?? '');
            $merged[$key] ??= ['listing_id' => $line['listing_id'], 'variant_id' => $line['variant_id'] ?? null, 'quantity' => 0];
            $merged[$key]['quantity'] += (int) $line['quantity'];
        }

        return array_values($merged);
    }

    /**
     * Range les articles par boutique. Dans la portee du visiteur, une annonce retiree ou d'une boutique fermee
     * n'existe pas ; dans celle de l'espace, elle est ecartee ici.
     *
     * @param  list<Wanted>  $lines
     * @param  array<string, string>  $fulfilments  adresse de la boutique => delivery ou pickup
     * @return array{baskets: list<Basket>, gone: list<Wanted>}
     */
    public function read(array $lines, ?int $wilaya, array $fulfilments): array
    {
        /** @var Collection<string, Listing> $listings */
        $listings = Listing::live()->with(['store.deliveryRates', 'variants', 'images'])->findMany(array_column($lines, 'listing_id'))
            ->filter(fn (Listing $listing) => $listing->store?->is_open)->keyBy('id');
        [$found, $gone] = [[], []];

        foreach ($lines as $line) {
            $listing = $listings->get($line['listing_id']);
            $active = $listing?->variants->where('is_active', true);
            $variant = $line['variant_id'] ? $active?->firstWhere('id', $line['variant_id']) : null;

            // Variante retiree, ou annonce declinee depuis que l'article est dans le panier
            if (!$listing || ($line['variant_id'] ? !$variant : $active->isNotEmpty())) {
                $gone[] = $line;

                continue;
            }
            $found[$listing->store_id][] = ['listing' => $listing, 'variant' => $variant, 'quantity' => $line['quantity']];
        }
        $baskets = array_map(function (array $lines) use ($wilaya, $fulfilments) {
            $store = $lines[0]['listing']->store;

            return new Basket($store, $lines, $wilaya, $fulfilments[$store->slug] ?? null);
        }, array_values($found));

        return ['baskets' => $baskets, 'gone' => $gone];
    }

    /**
     * @param  list<Basket>  $baskets
     * @param  list<Wanted>  $gone
     * @return array<string, mixed>
     */
    public static function toPublic(array $baskets, array $gone): array
    {
        $sum = fn (callable $amount) => (string) array_reduce($baskets, fn (BigDecimal $total, Basket $basket) => $total->plus($amount($basket)), BigDecimal::zero()->toScale(6));

        return [
            'stores' => array_map(fn (Basket $basket) => $basket->toPublic(), $baskets),
            'gone' => array_map(fn (array $line) => ['listing_id' => $line['listing_id'], 'variant_id' => $line['variant_id']], $gone),
            'subtotal' => $sum(fn (Basket $basket) => $basket->subtotal),
            'delivery_fee' => $sum(fn (Basket $basket) => $basket->deliveryFee ?? BigDecimal::zero()),
            'total' => $sum(fn (Basket $basket) => $basket->total()),
            'is_ready' => $baskets && !$gone && !array_filter($baskets, fn (Basket $basket) => !$basket->isReady()),
        ];
    }
}
