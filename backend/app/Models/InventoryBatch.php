<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class InventoryBatch extends Model
{
    use HasFactory, SoftDeletes, \App\Models\Concerns\HasUuid;

    /**
     * Indicates if the IDs are auto-incrementing.
     *
     * @var bool
     */
    public $incrementing = false;

    /**
     * The "type" of the auto-incrementing ID.
     *
     * @var string
     */
    protected $keyType = 'uuid';

    protected $fillable = [
        'workspace_id',
        'warehouse_id',
        'product_id',
        'variant_id',
        'purchase_item_id',
        'batch_number',
        'received_date',
        'expiry_date',
        'quantity_received',
        'quantity_remaining',
        'unit_cost',
        'unit_cost_currency',
        'currency_id',
        'exchange_rate_id',
        'wac_unit_cost',
        'status',
        'notes',
    ];

    protected $casts = [
        'received_date' => 'date',
        'expiry_date' => 'date',
        'quantity_received' => 'decimal:6',
        'quantity_remaining' => 'decimal:6',
        'unit_cost' => 'decimal:6',
        'unit_cost_currency' => 'decimal:6',
        'wac_unit_cost' => 'decimal:6',
        'deleted_at' => 'datetime',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }

    public function purchaseItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class);
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function exchangeRate(): BelongsTo
    {
        return $this->belongsTo(ExchangeRate::class, 'exchange_rate_id');
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class, 'batch_id');
    }
}