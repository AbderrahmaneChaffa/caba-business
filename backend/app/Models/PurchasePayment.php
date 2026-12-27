<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Argent verse au fournisseur, eventuellement dans une autre devise que celle de l'achat.
 * Definitif : une erreur s'annule avec un motif, puis se saisit de nouveau.
 */
class PurchasePayment extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = [
        'payment_method_id',
        'currency_id',
        'exchange_rate',
        'amount',
        'amount_dzd',
        'settled_amount',
        'payment_date',
        'reference',
        'notes',
        'created_by',
        'cancelled_at',
        'cancelled_by',
        'cancel_reason',
    ];

    protected $casts = [
        'payment_date' => 'date',
        'exchange_rate' => 'decimal:8',
        'amount' => 'decimal:6',
        'amount_dzd' => 'decimal:6',
        'settled_amount' => 'decimal:6',
        'cancelled_at' => 'datetime',
    ];

    public function scopeValid(Builder $query): void
    {
        $query->whereNull($query->qualifyColumn('cancelled_at'));
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class)->withTrashed();
    }

    public function method(): BelongsTo
    {
        return $this->belongsTo(PaymentMethod::class, 'payment_method_id');
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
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
