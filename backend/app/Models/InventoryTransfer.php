<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Deplacement entre deux depots. En route, la marchandise reste a l'entreprise mais n'est disponible nulle part. */
class InventoryTransfer extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = [
        'from_warehouse_id', 'to_warehouse_id', 'code', 'transfer_date', 'expected_date', 'received_date', 'status',
        'notes', 'created_by', 'received_by', 'cancelled_by', 'cancelled_at',
    ];

    protected $casts = [
        'transfer_date' => 'date',
        'expected_date' => 'date',
        'received_date' => 'date',
        'cancelled_at' => 'datetime',
    ];

    public function ensureInTransit(): void
    {
        if ($this->status !== 'in_transit') {
            throw new ApiException(409, 'INVALID_TRANSITION', "This transfer is already {$this->status}.");
        }
    }

    public function from(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'from_warehouse_id')->withTrashed();
    }

    public function to(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class, 'to_warehouse_id')->withTrashed();
    }

    /** Lots deplaces, dans l'ordre ou ils ont ete pris. */
    public function batches(): HasMany
    {
        return $this->hasMany(InventoryBatch::class, 'transfer_id')->orderBy('sequence');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function receivedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }
}
