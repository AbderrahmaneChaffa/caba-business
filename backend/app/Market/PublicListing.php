<?php

namespace App\Market;

use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\ProductImage;

/**
 * Ce qui sort d'une annonce vers le public, et rien d'autre. Ni produit, ni stock exact, ni cout : « left »
 * n'est donne que lorsqu'il ne reste presque rien.
 */
final class PublicListing
{
    private const LOW = 5;

    /** @return array<string, mixed> */
    public static function card(Listing $listing): array
    {
        $active = $listing->variants->where('is_active', true);
        $prices = $active->isEmpty() ? collect([ListingPrice::of($listing)]) : $active->map(fn (ListingVariant $variant) => ListingPrice::of($listing, $variant));
        $lowest = $prices->sortBy(fn (array $price) => (float) $price['price'])->first();

        return [
            ...$listing->only(['id', 'slug', 'title', 'unit_names', 'unit_quantity']),
            ...$lowest,
            // Des variantes a des prix differents : « a partir de »
            'has_range' => $prices->unique('price')->count() > 1,
            'promo_until' => $lowest['regular_price'] !== null ? $listing->promo_until?->toDateString() : null,
            'image' => $listing->images->first()?->card(),
            ...self::availability($listing->available),
            'has_variants' => $active->isNotEmpty(),
            'store' => $listing->store->only(['slug', 'name']),
            'category' => $listing->category?->card(),
        ];
    }

    /** @return array<string, mixed> */
    public static function page(Listing $listing): array
    {
        return [
            ...self::card($listing),
            ...$listing->only(['description', 'details', 'published_at']),
            'images' => $listing->images->map(fn (ProductImage $image) => $image->card()),
            'variants' => $listing->variants->where('is_active', true)->values()->map(fn (ListingVariant $variant) => [
                ...$variant->only(['id', 'name']),
                ...ListingPrice::of($listing, $variant),
                ...self::availability($variant->available),
            ]),
            'store' => [
                ...$listing->store->only(['slug', 'name', 'headline', 'wilaya', 'delivery_enabled', 'pickup_enabled', 'free_delivery_from']),
                'logo' => PublicImages::urls($listing->store->logo),
                'rates' => $listing->store->deliveryRates->map->only(['wilaya', 'fee', 'days_min', 'days_max']),
            ],
        ];
    }

    /** @return array{availability: 'in_stock'|'low'|'out', left: int|null} */
    private static function availability(?int $available): array
    {
        return [
            'availability' => match (true) {
                $available === null || $available > self::LOW => 'in_stock',
                $available > 0 => 'low',
                default => 'out',
            },
            'left' => $available !== null && $available > 0 && $available <= self::LOW ? $available : null,
        ];
    }
}
