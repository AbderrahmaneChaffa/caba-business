<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Ligne de vente. line_total est le prix net de la remise de ligne ; revenue retire aussi sa part de la
 * remise globale ; line_total_dzd ajoute a revenue sa part de taxe (tax_amount) et de livraison.
 * total_cost est fige a la confirmation : il ne bouge plus, quoi que coutent les lots ensuite.
 */
class SaleItem extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = [
        'product_id', 'variant_id', 'unit_id', 'quantity', 'quantity_base', 'unit_price', 'price_basis',
        'discount_percentage', 'discount_amount', 'tax_amount', 'line_total', 'charges_share', 'line_total_dzd', 'revenue', 'sort_order', 'notes',
    ];

    protected $casts = [
        'quantity' => 'decimal:6',
        'quantity_base' => 'decimal:6',
        'quantity_returned' => 'decimal:6',
        'unit_price' => 'decimal:6',
        'discount_percentage' => 'decimal:6',
        'discount_amount' => 'decimal:6',
        'tax_amount' => 'decimal:6',
        'line_total' => 'decimal:6',
        'charges_share' => 'decimal:6',
        'line_total_dzd' => 'decimal:6',
        'revenue' => 'decimal:6',
        'unit_cost' => 'decimal:6',
        'total_cost' => 'decimal:6',
        'sort_order' => 'integer',
    ];

    /** En unites de base. */
    public function returnable(): BigDecimal
    {
        return BigDecimal::of($this->quantity_base)->minus($this->quantity_returned);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class)->withTrashed();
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

    /** Lots dont sortent les pieces, dans l'ordre ou elles en sont sorties. */
    public function batches(): HasMany
    {
        return $this->hasMany(SaleItemBatch::class)->orderBy('position');
    }

    public function returnItems(): HasMany
    {
        return $this->hasMany(SaleReturnItem::class);
    }
}
