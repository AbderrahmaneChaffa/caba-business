<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Article commande. Titre, unite et prix sont ceux que l'acheteur a vus. « quantity_base » : ce qui est reserve. */
class MarketOrderItem extends Model
{
    use BelongsToWorkspace, HasUuid;

    public $timestamps = false;

    protected $guarded = ['id', 'workspace_id'];

    protected $casts = [
        'unit_names' => 'array',
        'quantity' => 'integer',
        'quantity_base' => 'decimal:6',
        'unit_price' => 'decimal:6',
        'line_total' => 'decimal:6',
        'is_limited' => 'boolean',
        'position' => 'integer',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(MarketOrder::class, 'order_id');
    }

    public function listing(): BelongsTo
    {
        return $this->belongsTo(Listing::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }
}
