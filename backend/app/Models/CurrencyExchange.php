<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Operation de change. Montants et taux sont definitifs : une erreur se corrige en annulant
 * l'operation puis en la saisissant de nouveau.
 */
class CurrencyExchange extends Model
{
    use BelongsToWorkspace, RecordsAudit, \App\Models\Concerns\HasUuid;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'workspace_id',
        'trip_id',
        'code',
        'exchange_date',
        'paid_currency_id',
        'paid_amount',
        'paid_rate',
        'amount_dzd',
        'received_currency_id',
        'received_amount',
        'effective_rate',
        'official_rate',
        'provider',
        'notes',
        'created_by',
        'cancelled_at',
        'cancelled_by',
        'cancel_reason',
    ];

    protected $casts = [
        'exchange_date' => 'date',
        'paid_amount' => 'decimal:6',
        'paid_rate' => 'decimal:8',
        'amount_dzd' => 'decimal:6',
        'received_amount' => 'decimal:6',
        'effective_rate' => 'decimal:8',
        'official_rate' => 'decimal:8',
        'cancelled_at' => 'datetime',
    ];

    public function scopeValid(Builder $query): void
    {
        $query->whereNull($query->qualifyColumn('cancelled_at'));
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class)->withTrashed();
    }

    public function paidCurrency(): BelongsTo
    {
        return $this->belongsTo(Currency::class, 'paid_currency_id');
    }

    public function receivedCurrency(): BelongsTo
    {
        return $this->belongsTo(Currency::class, 'received_currency_id');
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
