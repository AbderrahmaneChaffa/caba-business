<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExchangeRate extends Model
{
    use HasFactory, \App\Models\Concerns\HasUuid;

    protected $fillable = [
        'workspace_id',
        'from_currency_id',
        'to_currency_id',
        'rate_type',
        'rate',
        'rate_date',
        'source_id',
        'source_type',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'rate' => 'decimal:8',
        'rate_date' => 'date',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function fromCurrency(): BelongsTo
    {
        return $this->belongsTo(Currency::class, 'from_currency_id');
    }

    public function toCurrency(): BelongsTo
    {
        return $this->belongsTo(Currency::class, 'to_currency_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function source()
    {
        return $this->morphTo('source');
    }

    public function isOfficial(): bool
    {
        return $this->rate_type === 'official';
    }

    public function isActual(): bool
    {
        return $this->rate_type === 'actual';
    }

    public function isCustom(): bool
    {
        return $this->rate_type === 'custom';
    }

    public function isTransaction(): bool
    {
        return $this->rate_type === 'transaction';
    }
}