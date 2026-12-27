<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Quantites en unites de base : arrivees, et celles qui n'arriveront plus. */
class PurchaseReceptionItem extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = ['purchase_item_id', 'quantity', 'quantity_missing'];

    protected $casts = ['quantity' => 'decimal:6', 'quantity_missing' => 'decimal:6'];

    public function item(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class, 'purchase_item_id');
    }
}
