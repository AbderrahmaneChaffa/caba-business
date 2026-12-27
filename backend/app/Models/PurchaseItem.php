<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Ligne d'achat. line_total est le prix net de la remise de ligne, dans la devise de l'achat ;
 * charges_share, la part de la remise globale et des frais du fournisseur ; line_total_dzd, le tout en dinars.
 */
class PurchaseItem extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = [
        'product_id',
        'variant_id',
        'unit_id',
        'quantity',
        'quantity_base',
        'unit_price',
        'price_basis',
        'discount_percentage',
        'discount_amount',
        'line_total',
        'charges_share',
        'line_total_dzd',
        'sort_order',
        'notes',
    ];

    protected $casts = [
        'quantity' => 'decimal:6',
        'quantity_base' => 'decimal:6',
        'quantity_received' => 'decimal:6',
        'quantity_missing' => 'decimal:6',
        'unit_price' => 'decimal:6',
        'discount_percentage' => 'decimal:6',
        'discount_amount' => 'decimal:6',
        'line_total' => 'decimal:6',
        'charges_share' => 'decimal:6',
        'line_total_dzd' => 'decimal:6',
        'landed_cost_per_unit' => 'decimal:6',
        'landed_cost_per_unit_dzd' => 'decimal:6',
        'sort_order' => 'integer',
    ];

    /** En unites de base : ni arrive, ni declare manquant. */
    public function remainingToReceive(): BigDecimal
    {
        return BigDecimal::of($this->quantity_base)->minus($this->quantity_received)->minus($this->quantity_missing);
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class)->withTrashed();
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ExpenseAllocation::class);
    }

    /** Version en vigueur ; absente pour un brouillon ou un achat annule. */
    public function landedCost(): HasOne
    {
        return $this->hasOne(LandedCost::class)->where('is_current', true);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'variant_id')->withTrashed();
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }
}
