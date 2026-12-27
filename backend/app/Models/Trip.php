<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Voyage d'achat. Le budget est en dinars ; la devise du voyage n'est qu'une valeur proposee
 * dans les saisies. Les totaux sont calcules a la lecture (TripSummary), jamais recopies ici.
 */
class Trip extends Model
{
    use BelongsToWorkspace, HasFactory, RecordsAudit, SoftDeletes, \App\Models\Concerns\HasUuid;

    /** Statuts accessibles depuis chaque statut. Un voyage termine peut etre rouvert, une annulation corrigee. */
    public const TRANSITIONS = [
        'planned' => ['in_progress', 'cancelled'],
        'in_progress' => ['completed', 'cancelled'],
        'completed' => ['in_progress'],
        'cancelled' => ['planned'],
    ];

    public $incrementing = false;

    protected $keyType = 'string';

    protected $attributes = ['status' => 'planned'];

    protected $fillable = [
        'workspace_id',
        'code',
        'name',
        'description',
        'status',
        'departure_date',
        'return_date',
        'departure_city',
        'destination_city',
        'destination_country',
        'currency_id',
        'budget_amount',
        'created_by',
        'notes',
    ];

    protected $casts = [
        'departure_date' => 'date',
        'return_date' => 'date',
        'budget_amount' => 'decimal:6',
        'deleted_at' => 'datetime',
    ];

    /**
     * Voyage auquel rattacher une operation : un voyage annule n'en accepte plus. Un voyage termine
     * en accepte encore, une facture de douane arrive souvent apres le retour.
     */
    public static function open(?string $id): ?self
    {
        $trip = $id ? self::findOrFail($id) : null;

        if ($trip?->status === 'cancelled') {
            throw new ApiException(409, 'TRIP_CANCELLED', 'This trip is cancelled and accepts no more operations.');
        }

        return $trip;
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function budgets(): HasMany
    {
        return $this->hasMany(TripBudget::class);
    }

    public function exchanges(): HasMany
    {
        return $this->hasMany(CurrencyExchange::class);
    }

    public function exchangeRates(): HasMany
    {
        return $this->hasMany(ExchangeRate::class);
    }

    public function purchases(): HasMany
    {
        return $this->hasMany(Purchase::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(Document::class, 'related');
    }
}
