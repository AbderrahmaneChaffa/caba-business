<?php

namespace App\Market;

use App\Models\Listing;
use App\Models\ListingVariant;
use Brick\Math\BigDecimal;

/**
 * Prix du jour d'une annonce, pour l'affichage, le panier et la commande. Une variante sans prix a elle suit
 * celui de l'annonce, promotion comprise ; avec un prix a elle, elle a sa propre promotion, aux memes dates.
 */
final class ListingPrice
{
    /** Une promotion commence et finit a minuit, heure d'Algerie, quel que soit l'appareil de l'acheteur. */
    public const TIMEZONE = 'Africa/Algiers';

    public static function today(): string
    {
        return now(self::TIMEZONE)->toDateString();
    }

    public static function isPromoted(Listing $listing, ?string $today = null): bool
    {
        $today ??= self::today();

        return ($listing->promo_from === null || $listing->promo_from->toDateString() <= $today)
            && ($listing->promo_until === null || $listing->promo_until->toDateString() >= $today);
    }

    /** @return array{price: string, regular_price: string|null} « regular_price » : prix barre, s'il y a une promotion */
    public static function of(Listing $listing, ?ListingVariant $variant = null): array
    {
        [$regular, $promo] = $variant?->price !== null ? [$variant->price, $variant->promo_price] : [$listing->price, $listing->promo_price];
        $isPromoted = $promo !== null && BigDecimal::of($promo)->isLessThan($regular) && self::isPromoted($listing);

        return ['price' => $isPromoted ? $promo : $regular, 'regular_price' => $isPromoted ? $regular : null];
    }

    /** Meme regle en SQL, pour trier et filtrer : le prix le plus bas de l'annonce aujourd'hui. */
    public static function sql(): string
    {
        $today = "date '" . self::today() . "'";
        $promoted = "(listings.promo_from is null or listings.promo_from <= {$today}) and (listings.promo_until is null or listings.promo_until >= {$today})";
        $current = fn (string $price, string $promo) => "case when {$promo} < {$price} and {$promoted} then {$promo} else {$price} end";

        return "coalesce((select min(case when v.price is null then {$current('listings.price', 'listings.promo_price')} else {$current('v.price', 'v.promo_price')} end)
            from listing_variants v where v.listing_id = listings.id and v.is_active), {$current('listings.price', 'listings.promo_price')})";
    }
}
