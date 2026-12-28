<?php

namespace App\Market;

use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\Store;
use App\Models\StoreDeliveryRate;
use Brick\Math\BigDecimal;

/**
 * Part d'un panier qui revient a une boutique, aux prix et au stock du moment. Le meme calcul sert a montrer le
 * panier et a enregistrer la commande.
 *
 * @phpstan-type Line array{listing: Listing, variant: ListingVariant|null, quantity: int, price: string, regular_price: string|null, total: BigDecimal, issue: 'out'|'limited'|null, available: int|null}
 */
final class Basket
{
    private const SCALE = 6;

    /** @var list<Line> */
    public readonly array $lines;

    /** @var 'delivery'|'pickup' */
    public readonly string $fulfilment;

    public readonly BigDecimal $subtotal;

    /** Tarif de la wilaya choisie, si la boutique y livre. */
    public readonly ?StoreDeliveryRate $rate;

    /** Null tant que la wilaya n'est pas connue, ou si la boutique n'y livre pas. */
    public readonly ?BigDecimal $deliveryFee;

    /** @param  list<array{listing: Listing, variant: ListingVariant|null, quantity: int}>  $lines */
    public function __construct(public readonly Store $store, array $lines, public readonly ?int $wilaya, ?string $wanted)
    {
        $offered = array_keys(array_filter(['delivery' => $store->delivery_enabled, 'pickup' => $store->pickup_enabled]));
        $this->fulfilment = in_array($wanted, $offered, true) ? $wanted : $offered[0] ?? 'delivery';
        $this->lines = array_map(self::line(...), $lines);
        $this->subtotal = array_reduce($this->lines, fn (BigDecimal $sum, array $line) => $sum->plus($line['total']), BigDecimal::zero()->toScale(self::SCALE));
        $this->rate = $this->fulfilment === 'delivery' && $wilaya ? $store->deliveryRates->firstWhere('wilaya', $wilaya) : null;
        $this->deliveryFee = match (true) {
            $this->fulfilment === 'pickup' => BigDecimal::zero()->toScale(self::SCALE),
            $this->rate === null => null,
            $this->isFree() => BigDecimal::zero()->toScale(self::SCALE),
            default => BigDecimal::of($this->rate->fee)->toScale(self::SCALE),
        };
    }

    public function total(): BigDecimal
    {
        return $this->deliveryFee ? $this->subtotal->plus($this->deliveryFee) : $this->subtotal;
    }

    /** Peut etre commandee telle quelle. */
    public function isReady(): bool
    {
        return $this->deliveryFee !== null && !array_filter($this->lines, fn (array $line) => $line['issue'] !== null);
    }

    /** Moyen de paiement : un seul par mode de remise tant qu'aucun prestataire n'est choisi. */
    public function paymentMethod(): string
    {
        return array_key_first(array_filter(config('market.payments'), fn (array $method) => $method['fulfilment'] === $this->fulfilment));
    }

    /** @return array<string, mixed> */
    public function toPublic(): array
    {
        $store = $this->store;

        return [
            'store' => [
                ...$store->only(['slug', 'name', 'wilaya', 'delivery_enabled', 'delivery_note', 'free_delivery_from', 'pickup_enabled', 'pickup_note', 'commune', 'address']),
                'logo' => PublicImages::urls($store->logo),
                'rates' => $store->deliveryRates->map->only(['wilaya', 'fee', 'days_min', 'days_max'])->values(),
            ],
            'lines' => array_map(fn (array $line) => [
                'listing_id' => $line['listing']->id,
                'variant_id' => $line['variant']?->id,
                ...$line['listing']->only(['slug', 'title', 'unit_names', 'unit_quantity']),
                'variant' => $line['variant']?->name,
                'image' => $line['listing']->images->first()?->card(),
                'price' => $line['price'],
                'regular_price' => $line['regular_price'],
                'quantity' => $line['quantity'],
                'total' => (string) $line['total'],
                'issue' => $line['issue'],
                // Dit combien demander quand il n'y en a pas assez ; jamais le stock autrement
                'available' => $line['issue'] === 'limited' ? $line['available'] : null,
            ], $this->lines),
            'fulfilment' => $this->fulfilment,
            'payment_method' => $this->paymentMethod(),
            'subtotal' => (string) $this->subtotal,
            'delivery_fee' => $this->deliveryFee === null ? null : (string) $this->deliveryFee,
            // La wilaya est connue, et la boutique n'y livre pas
            'is_undeliverable' => $this->fulfilment === 'delivery' && $this->wilaya !== null && $this->rate === null,
            'days_min' => $this->rate?->days_min,
            'days_max' => $this->rate?->days_max,
            'total' => (string) $this->total(),
            'is_ready' => $this->isReady(),
        ];
    }

    private function isFree(): bool
    {
        return $this->store->free_delivery_from !== null && $this->subtotal->isGreaterThanOrEqualTo($this->store->free_delivery_from);
    }

    /**
     * @param  array{listing: Listing, variant: ListingVariant|null, quantity: int}  $line
     * @return Line
     */
    private static function line(array $line): array
    {
        ['listing' => $listing, 'variant' => $variant, 'quantity' => $quantity] = $line;
        $price = ListingPrice::of($listing, $variant);
        $available = $variant ? $variant->available : $listing->available;
        $issue = match (true) {
            $available === null || $available >= $quantity => null,
            $available === 0 => 'out',
            default => 'limited',
        };

        return [
            ...$line, ...$price, 'issue' => $issue, 'available' => $available,
            'total' => $issue === 'out' ? BigDecimal::zero()->toScale(self::SCALE) : BigDecimal::of($price['price'])->multipliedBy($quantity)->toScale(self::SCALE),
        ];
    }
}
