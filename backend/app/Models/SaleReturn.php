<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** Marchandise rendue par un client, en tout ou partie. */
class SaleReturn extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    public const REASONS = ['defective', 'wrong_item', 'changed_mind', 'other'];

    protected $fillable = [
        'id', 'warehouse_id', 'code', 'return_date', 'reason', 'notes', 'amount', 'revenue', 'cost', 'created_by',
        'cancelled_at', 'cancelled_by', 'cancel_reason',
    ];

    protected $casts = [
        'return_date' => 'date',
        'amount' => 'decimal:6',
        'revenue' => 'decimal:6',
        'cost' => 'decimal:6',
        'cancelled_at' => 'datetime',
    ];

    public function scopeValid(Builder $query): void
    {
        $query->whereNull($query->qualifyColumn('cancelled_at'));
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class)->withTrashed();
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleReturnItem::class);
    }

    /** Avoir en vigueur. */
    public function creditNote(): HasOne
    {
        return $this->hasOne(Invoice::class)->where('status', 'issued');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }
}
