<?php

namespace App\Market;

use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\Product;
use App\Models\Warehouse;
use App\Services\StockLedger;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Quantite que Caba Market peut encore vendre, recopiee dans l'annonce pour que les visiteurs et leurs filtres
 * la lisent sans acceder au stock. Seule la commande decide vraiment : elle recompte sous verrou.
 */
class ListingStock
{
    public function __construct(private readonly StockLedger $ledger)
    {
    }

    /**
     * A appeler dans la transaction qui a change le stock, une reservation, une limite ou le conditionnement.
     *
     * @param  iterable<string>  $products
     */
    public function refresh(iterable $products): void
    {
        $listings = Listing::with(['variants', 'product', 'store'])->whereIn('product_id', collect($products)->unique()->values())->orderBy('id')->lockForUpdate()->get();

        foreach ($listings as $listing) {
            $warehouse = $this->warehouse($listing);
            foreach ($listing->variants as $variant) {
                $variant->available = $this->count($listing, $variant->variant_id, $warehouse, $variant->quantity_left);
                ListingVariant::whereKey($variant->id)->toBase()->update(['available' => $variant->available]);
            }
            $active = $listing->variants->where('is_active', true);
            $available = $active->isEmpty()
                ? $this->count($listing, null, $warehouse, $listing->quantity_left)
                : ($active->contains(fn ($variant) => $variant->available === null) ? null : $active->sum('available'));

            Listing::whereKey($listing->id)->toBase()->update(['available' => $available]);
        }
    }

    /** Depot d'ou partent les commandes. */
    public function warehouse(Listing $listing): ?string
    {
        return $listing->store->warehouse_id ?? Warehouse::where('is_default', true)->value('id');
    }

    /** @return int|null unites de vente ; null : sans limite */
    public function count(Listing $listing, ?string $variant, ?string $warehouse, ?int $limit): ?int
    {
        if (!$listing->product->track_inventory) {
            return $limit;
        }
        $stock = $warehouse ? $this->ledger->available($listing->product_id, $variant, $warehouse) : BigDecimal::zero();
        $units = BigDecimal::max($stock, 0)->toBigRational()->dividedBy($listing->unit_quantity)->toScale(0, RoundingMode::Down)->toInt();

        return $limit === null ? $units : min($units, $limit);
    }
}
