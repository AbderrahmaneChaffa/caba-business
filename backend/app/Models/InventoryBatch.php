<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Lot : des pieces d'un meme produit arrivees ensemble, au meme cout. Seul StockLedger y ecrit.
 *
 * landed_unit_cost est le cout propre au lot ; unit_cost, celui qui sert a valoriser ses pieces : le meme
 * en FIFO, le cout moyen du produit sinon. Les deux suivent les depenses tardives, pour les pieces restantes.
 */
class InventoryBatch extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    /** Appartient encore a l'entreprise, y compris en route entre deux depots. */
    public const OWNED = ['active', 'in_transit'];

    protected $attributes = ['status' => 'active'];

    protected $fillable = [
        'workspace_id', 'warehouse_id', 'product_id', 'variant_id', 'purchase_item_id', 'origin_purchase_item_id', 'reception_id', 'adjustment_id',
        'transfer_id', 'received_date', 'quantity_received', 'quantity_remaining', 'carried_quantity', 'unit_cost',
        'landed_unit_cost', 'status',
    ];

    protected $casts = [
        'received_date' => 'date',
        'quantity_received' => 'decimal:6',
        'quantity_remaining' => 'decimal:6',
        'carried_quantity' => 'decimal:6',
        'unit_cost' => 'decimal:6',
        'landed_unit_cost' => 'decimal:6',
        'sequence' => 'integer',
    ];

    public function scopeOwned(Builder $query): void
    {
        $query->whereIn($query->qualifyColumn('status'), self::OWNED)->where($query->qualifyColumn('quantity_remaining'), '>', 0);
    }

    /** Lots d'un produit, et de cette variante precisement (ou sans variante). */
    public function scopeOf(Builder $query, string $product, ?string $variant): void
    {
        $query->where('product_id', $product)->where('variant_id', $variant);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'variant_id')->withTrashed();
    }

    public function purchaseItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class);
    }

    /** Pieces rendues par un client, a un cout qui n'est plus celui de leur achat. */
    public function originPurchaseItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class, 'origin_purchase_item_id');
    }

    public function adjustment(): BelongsTo
    {
        return $this->belongsTo(InventoryAdjustment::class);
    }

    public function transfer(): BelongsTo
    {
        return $this->belongsTo(InventoryTransfer::class);
    }
}
