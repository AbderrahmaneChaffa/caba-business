<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Correction du stock d'un produit, avec sa raison. Une erreur se repare par une autre correction. */
class InventoryAdjustment extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    /** Raisons possibles selon le sens : ce qui sort, ce qui entre, ce que l'on a compte. */
    public const REASONS = [
        'decrease' => ['damaged', 'lost', 'theft', 'expired', 'promotional', 'count_correction', 'other'],
        'increase' => ['opening', 'found', 'count_correction', 'other'],
        'correction' => ['count_correction'],
    ];

    protected $attributes = ['status' => 'approved'];

    protected $fillable = [
        'id', 'warehouse_id', 'product_id', 'variant_id', 'code', 'type', 'reason', 'adjustment_date', 'quantity',
        'counted_quantity', 'total_cost', 'notes', 'status', 'created_by', 'approved_by', 'approved_at',
    ];

    protected $casts = [
        'adjustment_date' => 'date',
        'quantity' => 'decimal:6',
        'counted_quantity' => 'decimal:6',
        'total_cost' => 'decimal:6',
        'approved_at' => 'datetime',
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

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
