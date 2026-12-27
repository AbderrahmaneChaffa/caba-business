<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Pieces d'une ligne de vente sorties d'un meme lot, au cout qu'elles avaient ce jour-la. */
class SaleItemBatch extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = ['batch_id', 'purchase_item_id', 'quantity', 'quantity_returned', 'unit_cost', 'total_cost', 'position'];

    protected $casts = [
        'quantity' => 'decimal:6',
        'quantity_returned' => 'decimal:6',
        'unit_cost' => 'decimal:6',
        'total_cost' => 'decimal:6',
        'position' => 'integer',
    ];

    public function returnable(): BigDecimal
    {
        return BigDecimal::of($this->quantity)->minus($this->quantity_returned);
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(InventoryBatch::class);
    }

    public function purchaseItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class);
    }
}
