<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Market\ListingStock;
use App\Models\InventoryBatch;
use App\Models\MarketOrderItem;
use App\Models\Product;
use App\Models\PurchaseItem;
use App\Models\SaleItemBatch;
use App\Models\StockMovement;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Seul endroit ou le stock change (FINANCIAL_BUSINESS_RULES, section 5). Chaque ecriture modifie des lots
 * et ajoute un mouvement, dans la transaction de l'operation qui la demande.
 *
 * - FIFO : le lot le plus ancien sort d'abord, a son propre cout.
 * - Cout moyen (WAC) : les pieces sortent dans le meme ordre, mais toutes au cout moyen du produit.
 * - Une piece rendue revient au cout auquel elle etait sortie : le cout d'une vente ne change jamais.
 *
 * Verrous : les produits, dans l'ordre de leur identifiant, toujours apres tous les autres (achat, voyage,
 * depenses, espace). Deux sorties simultanees d'un meme produit se suivent donc.
 *
 * @phpstan-type Source array{source_type: string, source_id: ?string, moved_on: string, reason?: ?string}
 */
class StockLedger
{
    private const SCALE = 6;

    /** @param  iterable<string>  $products */
    public function lock(iterable $products): void
    {
        Product::withTrashed()->whereIn('id', collect($products)->unique())->orderBy('id')->lock('for no key update')->get(['id']);
    }

    /** Quantite disponible dans un depot. */
    public function onHand(string $product, ?string $variant, string $warehouse): BigDecimal
    {
        return BigDecimal::of(InventoryBatch::of($product, $variant)->where('warehouse_id', $warehouse)->where('status', 'active')->sum('quantity_remaining'));
    }

    /** Pieces promises aux commandes de Caba Market qui attendent la reponse du commercant. */
    public function reserved(string $product, ?string $variant, string $warehouse): BigDecimal
    {
        return BigDecimal::of(MarketOrderItem::where('product_id', $product)->where('variant_id', $variant)
            ->whereHas('order', fn ($order) => $order->pending()->where('warehouse_id', $warehouse))->sum('quantity_base'));
    }

    /** Ce qui peut encore etre vendu depuis un depot : jamais negatif, meme si une correction a entame les reservations. */
    public function available(string $product, ?string $variant, string $warehouse): BigDecimal
    {
        return BigDecimal::max($this->onHand($product, $variant, $warehouse)->minus($this->reserved($product, $variant, $warehouse)), 0);
    }

    /**
     * Entree d'un lot neuf, au cout « landed_unit_cost ».
     *
     * @param  array<string, mixed>  $batch
     * @param  Source  $source
     */
    public function enter(array $batch, string $type, array $source): InventoryBatch
    {
        $value = $this->value($batch['product_id'], $batch['variant_id'] ?? null);
        $batch = InventoryBatch::create([
            ...$batch,
            'quantity_remaining' => $batch['quantity_received'],
            'carried_quantity' => $batch['quantity_received'],
            'unit_cost' => $batch['landed_unit_cost'],
        ]);
        $this->move($batch, BigDecimal::of($batch->quantity_received), $type, $source);
        $this->average($batch->product, $batch->variant_id, $value->plus(BigDecimal::of($batch->quantity_received)->multipliedBy($batch->unit_cost)));

        return $batch;
    }

    /**
     * Sort une quantite, les plus anciens lots d'abord. Refuse s'il n'y en a pas assez. Une vente ou un transfert
     * ne prend pas les pieces reservees ; une correction constate un fait, elle le peut.
     *
     * @param  Source  $source
     * @return Collection<int, array{batch: InventoryBatch, quantity: BigDecimal, carried: BigDecimal, cost: BigDecimal}>
     */
    public function withdraw(Product $product, ?string $variant, string $warehouse, BigDecimal $quantity, string $type, array $source): Collection
    {
        $available = $type === 'adjustment' ? $this->onHand($product->id, $variant, $warehouse) : $this->available($product->id, $variant, $warehouse);

        if ($available->isLessThan($quantity)) {
            throw new ApiException(409, 'INSUFFICIENT_STOCK', "Only {$available->strippedOfTrailingZeros()} left of {$product->name}.", [
                'available' => (string) $available, 'reserved' => (string) $this->reserved($product->id, $variant, $warehouse), 'product' => $product->name,
            ]);
        }
        $isTransfer = $type === 'transfer_out';
        $owned = $isTransfer ? null : BigDecimal::of(InventoryBatch::owned()->of($product->id, $variant)->sum('quantity_remaining'));
        $left = $quantity;
        $parts = collect();

        foreach (InventoryBatch::of($product->id, $variant)->where('warehouse_id', $warehouse)->where('status', 'active')->where('quantity_remaining', '>', 0)
            ->orderBy('received_date')->orderBy('sequence')->cursor() as $batch) {
            $part = BigDecimal::min($left, $batch->quantity_remaining);
            $remaining = BigDecimal::of($batch->quantity_remaining)->minus($part);
            // Un transfert emporte la part de cout des pieces deplacees, jamais plus qu'elles n'en comptent ;
            // au cout moyen, le surplus reste sur le lot d'origine, meme vide
            $carried = BigDecimal::min($part, BigDecimal::of($batch->carried_quantity)->multipliedBy($part)->dividedBy($batch->quantity_remaining, self::SCALE, RoundingMode::HalfEven));

            $batch->update([
                'quantity_remaining' => (string) $remaining,
                'carried_quantity' => $isTransfer || $product->costing_method === 'FIFO' ? (string) BigDecimal::of($batch->carried_quantity)->minus($carried) : $batch->carried_quantity,
                'status' => $remaining->isZero() ? 'depleted' : 'active',
            ]);
            $movement = $this->move($batch, $part->negated(), $type, $source);
            $parts->push(['batch' => $batch, 'quantity' => $part, 'carried' => $carried, 'cost' => BigDecimal::of($movement->total_cost)->negated()]);
            $left = $left->minus($part);

            if ($left->isZero()) {
                break;
            }
        }

        if (!$isTransfer && $product->costing_method === 'WAC') {
            // Une sortie au cout moyen emporte la meme part de chaque lot
            InventoryBatch::of($product->id, $variant)->where('carried_quantity', '>', 0)->toBase()
                ->update(['carried_quantity' => DB::raw("round(carried_quantity * {$owned->minus($quantity)} / {$owned}, 6)")]);
        }

        return $parts;
    }

    /** Lots partis d'un depot : presents nulle part jusqu'a leur arrivee, mais toujours a l'entreprise. */
    public function ship(InventoryBatch $from, BigDecimal $quantity, BigDecimal $carried, string $warehouse, string $transfer): InventoryBatch
    {
        return InventoryBatch::create([
            ...$from->only(['product_id', 'variant_id', 'purchase_item_id', 'origin_purchase_item_id', 'received_date', 'unit_cost', 'landed_unit_cost']),
            'warehouse_id' => $warehouse,
            'transfer_id' => $transfer,
            'quantity_received' => (string) $quantity,
            'quantity_remaining' => (string) $quantity,
            'carried_quantity' => (string) $carried,
            'status' => 'in_transit',
        ]);
    }

    /** @param  Source  $source */
    public function arrive(InventoryBatch $batch, string $warehouse, array $source): void
    {
        $batch->update(['warehouse_id' => $warehouse, 'status' => 'active']);
        $this->move($batch, BigDecimal::of($batch->quantity_remaining), 'transfer_in', $source);
    }

    /**
     * Annule l'entree d'un lot. Impossible des qu'une piece en est sortie, ou que son cout a compte dans une sortie.
     *
     * @param  Source  $source
     */
    public function reverse(InventoryBatch $batch, array $source): void
    {
        $untouched = fn (string $quantity) => BigDecimal::of($quantity)->isEqualTo($batch->quantity_received);

        if ($batch->status !== 'active' || !$untouched($batch->quantity_remaining) || !$untouched($batch->carried_quantity)) {
            $this->refuseUsed($batch);
        }
        $quantity = BigDecimal::of($batch->quantity_received);
        $value = $this->value($batch->product_id, $batch->variant_id)->minus($quantity->multipliedBy($batch->landed_unit_cost));

        $batch->update(['quantity_remaining' => '0', 'carried_quantity' => '0', 'unit_cost' => $batch->landed_unit_cost, 'status' => 'cancelled']);
        $this->move($batch, $quantity->negated(), 'out', $source);
        $this->average($batch->product, $batch->variant_id, $value);
    }

    /**
     * Des pieces vendues reviennent (vente annulee, retour d'un client), au cout qu'elles avaient en sortant.
     * Elles reprennent leur place dans leur lot tant qu'il est dans ce depot et a ce meme cout ; sinon, elles
     * forment un lot a part, a leur date d'arrivee d'origine.
     *
     * @param  Source  $source
     */
    public function giveBack(SaleItemBatch $part, BigDecimal $quantity, string $warehouse, array $source): InventoryBatch
    {
        $origin = $part->batch()->firstOrFail();

        if ($origin->product->costing_method === 'FIFO' && $origin->warehouse_id === $warehouse && $origin->status !== 'cancelled'
            && BigDecimal::of($origin->landed_unit_cost)->isEqualTo($part->unit_cost)) {
            $origin->update([
                'unit_cost' => $origin->landed_unit_cost,
                'quantity_remaining' => (string) $quantity->plus($origin->quantity_remaining),
                'carried_quantity' => (string) $quantity->plus($origin->carried_quantity),
                'status' => 'active',
            ]);
            $this->move($origin, $quantity, 'return', $source);

            return $origin;
        }
        // Toujours au cout de son achat, le nouveau lot suivra comme les autres ses depenses tardives ; sinon il garde le sien
        $isCurrent = BigDecimal::of($origin->landed_unit_cost)->isEqualTo($part->unit_cost);

        return $this->enter([
            ...$origin->only(['product_id', 'variant_id', 'adjustment_id', 'received_date']),
            'warehouse_id' => $warehouse,
            'purchase_item_id' => $isCurrent ? $origin->purchase_item_id : null,
            'origin_purchase_item_id' => $isCurrent ? $origin->origin_purchase_item_id : $part->purchase_item_id,
            'quantity_received' => (string) $quantity,
            'landed_unit_cost' => $part->unit_cost,
        ], 'return', $source);
    }

    /**
     * Retire des pieces que « giveBack » avait remises en stock. Impossible si elles sont reparties, ou si
     * leur cout a change depuis.
     *
     * @param  Source  $source
     */
    public function takeBack(SaleItemBatch $part, InventoryBatch $batch, BigDecimal $quantity, array $source): void
    {
        $isOwnBatch = $batch->id !== $part->batch_id;

        if (!BigDecimal::of($batch->landed_unit_cost)->isEqualTo($part->unit_cost) || (!$isOwnBatch && $quantity->isGreaterThan($batch->carried_quantity))) {
            $this->refuseUsed($batch);
        }
        if ($this->available($batch->product_id, $batch->variant_id, $batch->warehouse_id)->isLessThan($quantity)) {
            throw new ApiException(409, 'STOCK_RESERVED', 'Caba Market orders are waiting for these goods.', ['product' => $batch->product->name]);
        }
        if ($isOwnBatch) {
            $this->reverse($batch, $source);

            return;
        }
        $remaining = BigDecimal::of($batch->quantity_remaining)->minus($quantity);
        $batch->update([
            'quantity_remaining' => (string) $remaining,
            'carried_quantity' => (string) BigDecimal::of($batch->carried_quantity)->minus($quantity),
            'status' => $remaining->isZero() ? 'depleted' : 'active',
        ]);
        $this->move($batch, $quantity->negated(), 'out', $source);
    }

    /**
     * Cout de revient corrige apres la reception (depense tardive, estimation remplacee). Seules les pieces
     * encore en stock changent de cout ; ce qui est sorti garde le sien.
     *
     * @param  Collection<int, PurchaseItem>  $items  lignes dont le cout vient de changer
     */
    public function revalue(Collection $items): void
    {
        $costs = $items->pluck('landed_cost_per_unit_dzd', 'id')->filter(fn (?string $cost) => $cost !== null);
        $affected = InventoryBatch::whereIn('purchase_item_id', $costs->keys())->where('carried_quantity', '>', 0);

        if ($costs->isEmpty() || !(clone $affected)->exists()) {
            return;
        }
        $this->lock((clone $affected)->pluck('product_id'));

        foreach ($affected->with('product')->orderBy('sequence')->get() as $batch) {
            $gap = BigDecimal::of($costs[$batch->purchase_item_id])->minus($batch->landed_unit_cost);

            if ($gap->isZero()) {
                continue;
            }
            $change = $gap->multipliedBy($batch->carried_quantity);
            $value = $this->value($batch->product_id, $batch->variant_id)->plus($change);
            $batch->landed_unit_cost = $costs[$batch->purchase_item_id];

            if ($batch->product->costing_method === 'FIFO') {
                $batch->unit_cost = $batch->landed_unit_cost;
            }
            $batch->save();
            $this->average($batch->product, $batch->variant_id, $value);
            $this->move($batch->refresh(), BigDecimal::zero(), 'revaluation', [
                'source_type' => 'purchase', 'source_id' => $batch->purchaseItem->purchase_id, 'moved_on' => $this->today(),
            ], $change);
        }
    }

    /** Dernier cout connu d'un produit, pour une entree dont personne n'a donne le prix. */
    public function lastCost(string $product, ?string $variant): ?string
    {
        $batches = InventoryBatch::where('product_id', $product)->where('status', '<>', 'cancelled')->orderByDesc('sequence');

        return (clone $batches)->where('variant_id', $variant)->value('unit_cost') ?? $batches->value('unit_cost');
    }

    /** Ce qu'il reste, dit a la personne qui saisit la quantite. */
    public static function shortage(ApiException $error): string
    {
        $number = fn (string $key) => (string) BigDecimal::of($error->details[$key])->strippedOfTrailingZeros();

        return __(BigDecimal::of($error->details['reserved'])->isZero() ? 'validation.stock_insufficient' : 'validation.stock_reserved', [
            'available' => $number('available'), 'reserved' => $number('reserved'),
        ]);
    }

    private function refuseUsed(InventoryBatch $batch): never
    {
        throw new ApiException(409, 'STOCK_USED', 'Some of these goods have already left the stock.', ['product' => $batch->product->name]);
    }

    /** Valeur de tout ce que l'entreprise possede de ce produit, y compris en route. */
    private function value(string $product, ?string $variant): BigDecimal
    {
        return BigDecimal::of(InventoryBatch::owned()->of($product, $variant)->toBase()->selectRaw('coalesce(sum(quantity_remaining * unit_cost), 0) as value')->value('value'));
    }

    /** Au cout moyen, tous les lots prennent le meme cout : valeur totale / quantite totale. */
    private function average(Product $product, ?string $variant, BigDecimal $value): void
    {
        if ($product->costing_method !== 'WAC') {
            return;
        }
        $batches = InventoryBatch::owned()->of($product->id, $variant);
        $quantity = BigDecimal::of((clone $batches)->sum('quantity_remaining'));

        if (!$quantity->isZero()) {
            $batches->toBase()->update(['unit_cost' => (string) BigDecimal::max($value, 0)->dividedBy($quantity, self::SCALE, RoundingMode::HalfEven)]);
        }
    }

    /** @param  Source  $source */
    private function move(InventoryBatch $batch, BigDecimal $quantity, string $type, array $source, ?BigDecimal $value = null): StockMovement
    {
        $after = $this->onHand($batch->product_id, $batch->variant_id, $batch->warehouse_id);

        $movement = StockMovement::create([
            ...$batch->only(['warehouse_id', 'product_id', 'variant_id', 'unit_cost']),
            ...$source,
            'batch_id' => $batch->id,
            'type' => $type,
            'quantity' => (string) $quantity,
            'quantity_before' => (string) $after->minus($quantity),
            'quantity_after' => (string) $after,
            'total_cost' => (string) ($value ?? $quantity->multipliedBy($batch->unit_cost))->toScale(self::SCALE, RoundingMode::HalfEven),
            'created_by' => Auth::id(),
        ]);
        if (!$quantity->isZero()) {
            app(ListingStock::class)->refresh([$batch->product_id]);
        }

        return $movement;
    }

    /** Date du jour de l'entreprise ; celle de l'application hors requete. */
    private function today(): string
    {
        $workspace = app()->bound('current_workspace') ? app('current_workspace') : null;

        return now($workspace?->timezone)->toDateString();
    }
}
