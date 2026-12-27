<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Entree ou sortie d'un lot. PostgreSQL refuse de modifier ou d'effacer une ligne : la somme des
 * mouvements explique toujours le stock. « revaluation » change le cout, pas la quantite.
 */
class StockMovement extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    public const TYPES = ['in', 'out', 'transfer_in', 'transfer_out', 'adjustment', 'return', 'revaluation'];

    protected $fillable = [
        'warehouse_id', 'product_id', 'variant_id', 'batch_id', 'type', 'source_type', 'source_id', 'moved_on',
        'quantity', 'quantity_before', 'quantity_after', 'unit_cost', 'total_cost', 'reason', 'created_by',
    ];

    protected $casts = [
        'moved_on' => 'date',
        'quantity' => 'decimal:6',
        'quantity_before' => 'decimal:6',
        'quantity_after' => 'decimal:6',
        'unit_cost' => 'decimal:6',
        'total_cost' => 'decimal:6',
        'sequence' => 'integer',
    ];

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

    public function batch(): BelongsTo
    {
        return $this->belongsTo(InventoryBatch::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
