<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Ligne d'un retour. « restock » est faux pour une piece perdue : son cout reste alors a la charge de la vente. */
class SaleReturnItem extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = ['sale_item_id', 'quantity', 'restock', 'amount', 'revenue', 'cost'];

    protected $casts = [
        'quantity' => 'decimal:6',
        'restock' => 'boolean',
        'amount' => 'decimal:6',
        'revenue' => 'decimal:6',
        'cost' => 'decimal:6',
    ];

    public function item(): BelongsTo
    {
        return $this->belongsTo(SaleItem::class, 'sale_item_id');
    }

    public function batches(): HasMany
    {
        return $this->hasMany(SaleReturnBatch::class);
    }
}
