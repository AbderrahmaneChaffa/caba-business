<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Argent recu du client (payment) ou rendu apres un retour (refund). Definitif : une erreur s'annule avec
 * un motif, puis se saisit de nouveau.
 */
class SalePayment extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = [
        'type', 'payment_method_id', 'currency_id', 'amount', 'amount_dzd', 'payment_date', 'reference', 'notes', 'created_by',
        'cancelled_at', 'cancelled_by', 'cancel_reason',
    ];

    protected $casts = [
        'payment_date' => 'date',
        'amount' => 'decimal:6',
        'amount_dzd' => 'decimal:6',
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

    public function method(): BelongsTo
    {
        return $this->belongsTo(PaymentMethod::class, 'payment_method_id');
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
