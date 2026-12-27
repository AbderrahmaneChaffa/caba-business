<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExchangeRateNotebook extends Model
{
    use HasFactory, \App\Models\Concerns\HasUuid;

    protected $fillable = [
        'workspace_id',
        'name',
        'description',
        'base_currency_id',
        'currency_ids',
        'frequency',
        'is_active',
        'last_fetched_at',
        'last_rates',
        'created_by',
    ];

    protected $casts = [
        'currency_ids' => 'array',
        'last_rates' => 'array',
        'is_active' => 'boolean',
        'last_fetched_at' => 'datetime',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function baseCurrency(): BelongsTo
    {
        return $this->belongsTo(Currency::class, 'base_currency_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function currencies()
    {
        return Currency::whereIn('id', $this->currency_ids ?? []);
    }
}