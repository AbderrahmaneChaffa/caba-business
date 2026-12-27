<?php

namespace App\Models;

use App\Concerns\RecordsAudit;
use App\Concerns\SharedReference;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Currency extends Model
{
    use HasFactory, RecordsAudit, SharedReference, \App\Models\Concerns\HasUuid;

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
        'code',
        'name',
        'symbol',
        'symbol_native',
        'decimal_places',
        'thousands_separator',
        'decimal_separator',
        'symbol_first',
        'is_base',
        'is_active',
        'is_custom',
        'sort_order',
    ];

    protected $casts = [
        'is_base' => 'boolean',
        'is_active' => 'boolean',
        'is_custom' => 'boolean',
    ];

    public function exchangeRatesFrom()
    {
        return $this->hasMany(ExchangeRate::class, 'from_currency_id');
    }

    public function exchangeRatesTo()
    {
        return $this->hasMany(ExchangeRate::class, 'to_currency_id');
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    public function scopeBase($query)
    {
        return $query->where('is_base', true);
    }

    public function format(float $amount): string
    {
        $formatted = number_format($amount, $this->decimal_places, $this->decimal_separator, $this->thousands_separator);

        if ($this->symbol_first) {
            return $this->symbol . $formatted;
        }

        return $formatted . ' ' . $this->symbol;
    }

    public function parse(string $formatted): float
    {
        $cleaned = str_replace([$this->symbol, $this->thousands_separator, ' '], '', $formatted);
        $cleaned = str_replace($this->decimal_separator, '.', $cleaned);

        return (float) $cleaned;
    }
}