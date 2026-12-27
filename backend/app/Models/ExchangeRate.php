<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class ExchangeRate extends Model
{
    use BelongsToWorkspace, HasFactory, RecordsAudit, \App\Models\Concerns\HasUuid;

    // Entre deux taux saisis dans la meme seconde, le dernier l'emporte
    protected $dateFormat = 'Y-m-d H:i:s.u';

    protected $fillable = [
        'workspace_id',
        'from_currency_id',
        'to_currency_id',
        'rate_type',
        'rate',
        'rate_date',
        'source',
        'source_id',
        'source_type',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'rate' => 'decimal:8',
        'rate_date' => 'date',
    ];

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

    /** Achat, depense ou vente dont provient un taux de transaction. */
    public function origin(): MorphTo
    {
        return $this->morphTo('origin', 'source_type', 'source_id');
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