<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Boutique en ligne d'un espace. « status » dit ce qu'ont decide le commercant et l'administration ;
 * « is_open », calcule par StoreService, dit si les visiteurs la voient.
 */
class Store extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $attributes = ['status' => 'draft', 'is_open' => false, 'delivery_enabled' => false, 'pickup_enabled' => false];

    protected $guarded = ['id', 'workspace_id'];

    protected $casts = [
        'is_open' => 'boolean',
        'delivery_enabled' => 'boolean',
        'pickup_enabled' => 'boolean',
        'free_delivery_from' => 'decimal:6',
        'submitted_at' => 'datetime',
        'opened_at' => 'datetime',
    ];

    /** Ce que voient les visiteurs. La base l'impose deja ; l'application le demande aussi. */
    public function scopeOpen(Builder $query): void
    {
        $query->where($query->qualifyColumn('is_open'), true);
    }

    /** Boutique de l'espace en cours. */
    public static function mine(): self
    {
        return self::first() ?? throw new ApiException(404, 'STORE_MISSING', 'This workspace has no online store yet.');
    }

    public function deliveryRates(): HasMany
    {
        return $this->hasMany(StoreDeliveryRate::class)->orderBy('wilaya');
    }

    public function listings(): HasMany
    {
        return $this->hasMany(Listing::class);
    }

    /** Signalements et reclamations qui la concernent. */
    public function cases(): HasMany
    {
        return $this->hasMany(MarketCase::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }
}
