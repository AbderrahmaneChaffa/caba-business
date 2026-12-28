<?php

namespace App\Market;

use App\Exceptions\ApiException;
use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\MarketCategory;
use App\Models\Product;
use App\Models\Store;
use App\Models\SystemSetting;
use App\Models\Unit;
use App\Services\Notifier;
use App\Services\StockLedger;
use App\Services\UnitConverter;
use Brick\Math\BigDecimal;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Annonces d'une boutique : saisie, publication, retrait, et suivi du produit qu'elles citent. */
class ListingService
{
    /** Ce que le commercant peut faire : action => [etats de depart, etat d'arrivee]. */
    private const MERCHANT = [
        'publish' => [['draft', 'paused', 'rejected'], 'published'],
        'pause' => [['published', 'pending'], 'paused'],
    ];

    private const PLATFORM = [
        'approve' => [['pending'], 'published'],
        'reject' => [['pending'], 'rejected'],
        'remove' => [['pending', 'published', 'paused'], 'removed'],
        'restore' => [['removed'], 'paused'],
    ];

    public function __construct(
        private readonly StockLedger $ledger,
        private readonly ListingStock $stock,
        private readonly UnitConverter $units,
        private readonly Notifier $notifier,
        private readonly PublicImages $images,
    ) {
    }

    /** @param  array<string, mixed>  $data */
    public function save(?string $id, array $data): Listing
    {
        return DB::transaction(function () use ($id, $data) {
            $store = Store::mine();
            $listing = $id ? Listing::findOrFail($id) : new Listing(['store_id' => $store->id, 'product_id' => $data['product_id']]);
            // Meme ordre que les ventes : le produit d'abord, l'annonce ensuite
            $this->ledger->lock([$listing->product_id]);
            $product = Product::with(['baseUnit', 'packagings', 'variants' => fn ($query) => $query->where('is_active', true)])->findOrFail($listing->product_id);
            $listing = $id ? Listing::lockForUpdate()->findOrFail($id) : $listing;

            if ($listing->status === 'removed') {
                throw new ApiException(409, 'LISTING_REMOVED', 'This listing was removed by the platform.');
            }
            $unit = Unit::findOrFail($data['unit_id'] ?? $listing->unit_id ?? $product->sale_unit_id ?? $product->base_unit_id);
            $listing->fill([...Arr::except($data, ['product_id', 'variants', 'quantity_left']), 'unit_id' => $unit->id, 'unit_quantity' => $this->unitQuantity($product, $unit)]);
            if (array_key_exists('quantity_left', $data)) {
                $listing->quantity_left = $data['quantity_left'];
            }
            $listing->slug ??= $this->address($listing->title);
            $this->describe($listing, $product, $unit);
            $this->checkPrices($listing, $data['variants'] ?? []);
            $listing->save();

            if (array_key_exists('variants', $data)) {
                $this->syncVariants($listing, $product, $data['variants']);
            }
            if (in_array($listing->status, ['pending', 'published'], true) && $missing = $this->missing($listing->load(['variants', 'images']))) {
                throw new ApiException(422, 'LISTING_INCOMPLETE', 'A published listing must stay complete.', ['missing' => $missing]);
            }

            return $this->settle($listing, $product);
        }, 3);
    }

    public function change(string $id, string $action): Listing
    {
        return DB::transaction(function () use ($id, $action) {
            $listing = Listing::lockForUpdate()->findOrFail($id);
            $status = $this->next($listing, self::MERCHANT, $action);

            if ($action === 'publish') {
                if ($missing = $this->missing($listing->load(['variants', 'images']))) {
                    throw new ApiException(422, 'LISTING_INCOMPLETE', 'The listing is missing information.', ['missing' => $missing]);
                }
                $status = SystemSetting::current()['market_review_listings'] && $listing->published_at === null ? 'pending' : $status;
            }

            return $this->apply($listing, $status, null);
        });
    }

    /**
     * Decision de l'administration. Le commercant en est prevenu, avec le motif.
     *
     * @param  key-of<self::PLATFORM>  $action
     */
    public function decide(Listing $listing, string $action, ?string $reason): Listing
    {
        return DB::transaction(function () use ($listing, $action, $reason) {
            $listing = Listing::lockForUpdate()->findOrFail($listing->id);
            $listing = $this->apply($listing, $this->next($listing, self::PLATFORM, $action), $reason);

            if ($action === 'remove') {
                // Les adresses des photos ont pu etre partagees : elles changent
                foreach ($listing->images()->get() as $image) {
                    $image->update(['file_path' => $this->images->rename($image->file_path)]);
                }
            }
            $this->notifier->tell($listing->workspace_id, 'listing_status', ['listing_id' => $listing->id, 'title' => $listing->title, 'action' => $action, 'reason' => $reason]);

            return $listing;
        });
    }

    public function delete(string $id): void
    {
        DB::transaction(function () use ($id) {
            $listing = Listing::lockForUpdate()->findOrFail($id);
            if ($listing->status === 'removed') {
                throw new ApiException(409, 'LISTING_REMOVED', 'This listing was removed by the platform.');
            }
            $listing->delete();
        });
    }

    /** Le produit a change (nom d'une variante, contenu du carton, archivage) : son annonce suit. */
    public function productChanged(Product $product): void
    {
        $listing = Listing::where('product_id', $product->id)->lockForUpdate()->first();

        if (!$listing) {
            return;
        }
        $product = Product::withTrashed()->with(['baseUnit', 'packagings', 'variants' => fn ($query) => $query->where('is_active', true)])->findOrFail($product->id);
        $unit = Unit::findOrFail($listing->unit_id);
        // Le carton n'est plus decrit sur la fiche : l'annonce ne peut plus etre vendue ainsi
        $isSellable = $this->units->factor($product, $unit) !== null;

        if ($isSellable) {
            $listing->unit_quantity = $this->unitQuantity($product, $unit);
            $this->describe($listing, $product, $unit);
        } elseif ($listing->status === 'published') {
            $listing->status = 'paused';
        }
        $kept = $product->variants->keyBy('id');
        foreach ($listing->variants()->get() as $variant) {
            $kept->has($variant->variant_id) ? $variant->update(['name' => $kept[$variant->variant_id]->name]) : $variant->delete();
        }
        $this->settle($listing, $product);
    }

    /**
     * La recherche trouve aussi une annonce par le nom de sa categorie. En une requete : une categorie peut
     * contenir des milliers d'annonces.
     *
     * @param  array<string, string>  $before  noms remplaces
     */
    public function categoryRenamed(MarketCategory $category, array $before): void
    {
        [$old, $new] = [SearchText::of(...array_values($before)), SearchText::of(...array_values($category->name))];

        if ($old !== $new && $old !== '') {
            Listing::withoutGlobalScope('workspace')->where('market_category_id', $category->id)->toBase()
                ->update(['search_text' => DB::raw('replace(search_text, ' . DB::escape($old) . ', ' . DB::escape($new) . ')')]);
        }
    }

    /** Un autre depot expedie desormais les commandes. */
    public function warehouseChanged(Store $store): void
    {
        $products = Listing::where('store_id', $store->id)->pluck('product_id');
        $this->ledger->lock($products);
        $this->stock->refresh($products);
    }

    /**
     * Ce qui manque pour publier, dans l'ordre du formulaire.
     *
     * @return list<string>
     */
    public function missing(Listing $listing): array
    {
        $product = $listing->product;

        return array_keys(array_filter([
            'product' => $product->trashed() || !$product->is_active || !$product->is_sellable,
            'category' => $listing->market_category_id === null,
            'photo' => $listing->images->isEmpty(),
            // Un produit decline se vend par variante : son stock est compte ainsi
            'variants' => $product->variants()->where('is_active', true)->exists() && $listing->variants->where('is_active', true)->isEmpty(),
        ]));
    }

    private function apply(Listing $listing, string $status, ?string $reason): Listing
    {
        $listing->fill(['status' => $status, 'status_reason' => $reason, 'published_at' => $status === 'published' ? $listing->published_at ?? now() : $listing->published_at]);

        return $this->settle($listing, $listing->product);
    }

    /** Visibilite et quantite disponible, apres tout changement. */
    private function settle(Listing $listing, Product $product): Listing
    {
        $listing->is_live = $listing->status === 'published' && !$product->trashed() && $product->is_active && $product->is_sellable
            && !($product->variants()->where('is_active', true)->exists() && !$listing->variants()->where('is_active', true)->exists());
        $listing->save();
        $this->stock->refresh([$listing->product_id]);

        return $listing->refresh();
    }

    private function describe(Listing $listing, Product $product, Unit $unit): void
    {
        // « is_shared » : l'interface traduit les unites communes, et garde le nom choisi pour les autres
        $names = fn (Unit $unit) => [...$unit->only(['name', 'symbol']), 'is_shared' => $unit->isShared()];
        $listing->unit_names = ['unit' => $names($unit), 'base' => $names($product->baseUnit)];
        $category = $listing->market_category_id ? MarketCategory::find($listing->market_category_id) : null;
        $listing->search_text = SearchText::of($listing->title, ...array_values($category?->name ?? []), ...array_column($listing->details ?? [], 'value'));
    }

    private function unitQuantity(Product $product, Unit $unit): string
    {
        try {
            return (string) $this->units->toBase($product, '1', $unit);
        } catch (ApiException) {
            throw ValidationException::withMessages(['unit_id' => __('validation.packaging_required')]);
        }
    }

    /** @param  list<array<string, mixed>>  $variants */
    private function checkPrices(Listing $listing, array $variants): void
    {
        $refuse = fn (string $field) => throw ValidationException::withMessages([$field => __('validation.promo_not_lower')]);

        if ($listing->promo_price !== null && BigDecimal::of($listing->promo_price)->isGreaterThanOrEqualTo($listing->price)) {
            $refuse('promo_price');
        }
        foreach ($variants as $index => $variant) {
            if (isset($variant['promo_price']) && (!isset($variant['price']) || BigDecimal::of($variant['promo_price'])->isGreaterThanOrEqualTo($variant['price']))) {
                $refuse("variants.{$index}.promo_price");
            }
        }
    }

    /** @param  list<array<string, mixed>>  $rows */
    private function syncVariants(Listing $listing, Product $product, array $rows): void
    {
        $known = $product->variants->keyBy('id');
        $current = $listing->variants()->get()->keyBy('variant_id');
        $current->whereNotIn('variant_id', array_column($rows, 'variant_id'))->each->delete();

        foreach ($rows as $index => $row) {
            if (!$known->has($row['variant_id'])) {
                throw ValidationException::withMessages(["variants.{$index}.variant_id" => __('validation.exists', ['attribute' => __('validation.attributes.variant_id')])]);
            }
            /** @var ListingVariant $variant */
            $variant = $current->get($row['variant_id']) ?? $listing->variants()->make(['variant_id' => $row['variant_id']]);
            $variant->fill([...Arr::only($row, ['price', 'promo_price', 'is_active', 'quantity_left']), 'name' => $known[$row['variant_id']]->name, 'position' => $index])->save();
        }
    }

    /** Adresse lisible, et assez aleatoire pour ne pas buter sur celle d'une autre boutique. */
    private function address(string $title): string
    {
        return trim(Str::limit(Str::slug($title), 90, ''), '-') . '-' . Str::lower(Str::random(8));
    }

    /** @param  array<string, array{list<string>, string}>  $transitions */
    private function next(Listing $listing, array $transitions, string $action): string
    {
        [$from, $to] = $transitions[$action];

        if (!in_array($listing->status, $from, true)) {
            throw new ApiException(409, 'INVALID_TRANSITION', "This action is not possible for a listing that is {$listing->status}.");
        }

        return $to;
    }
}
