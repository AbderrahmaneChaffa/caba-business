<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Pieces rendues : de quelle sortie elles viennent, et dans quel lot elles sont retournees. */
class SaleReturnBatch extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = ['sale_item_batch_id', 'batch_id', 'quantity'];

    protected $casts = ['quantity' => 'decimal:6'];

    public function part(): BelongsTo
    {
        return $this->belongsTo(SaleItemBatch::class, 'sale_item_batch_id');
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(InventoryBatch::class);
    }
}
