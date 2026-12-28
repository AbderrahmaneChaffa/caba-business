<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Annonce d'un produit sur Caba Market : ce que l'acheteur lit et paie. Le produit, son cout et son stock
 * restent dans l'espace. « is_live » et « available » sont calcules (ListingService, ListingStock).
 */
class Listing extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $attributes = ['status' => 'draft', 'is_live' => false, 'details' => '[]', 'available' => 0, 'sold_count' => 0];

    protected $guarded = ['id', 'workspace_id'];

    /** Calcules : ils n'encombrent pas le journal. */
    protected $hidden = ['search_text', 'available', 'sold_count'];

    protected $casts = [
        'details' => 'array',
        'unit_names' => 'array',
        'unit_quantity' => 'decimal:6',
        'price' => 'decimal:6',
        'promo_price' => 'decimal:6',
        'promo_from' => 'date:Y-m-d',
        'promo_until' => 'date:Y-m-d',
        'is_live' => 'boolean',
        'quantity_left' => 'integer',
        'available' => 'integer',
        'sold_count' => 'integer',
        'published_at' => 'datetime',
    ];

    /** Ce que voient les visiteurs. La base l'impose deja ; l'application le demande aussi. */
    public function scopeLive(Builder $query): void
    {
        $query->where($query->qualifyColumn('is_live'), true);
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(MarketCategory::class, 'market_category_id');
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ListingVariant::class)->orderBy('position')->orderBy('name');
    }

    /** Signalements : l'espace lui-meme n'en voit aucun. */
    public function cases(): HasMany
    {
        return $this->hasMany(MarketCase::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class, 'product_id', 'product_id')->orderBy('sort_order')->orderBy('id');
    }
}
