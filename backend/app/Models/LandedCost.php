<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Cout de revient d'une ligne d'achat a un moment donne. Une version ne se modifie jamais : un nouveau
 * calcul en ajoute une autre, qui devient la version en vigueur.
 */
class LandedCost extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = [
        'purchase_id', 'purchase_item_id', 'version', 'is_current', 'product_cost', 'expenses_total', 'total_landed_cost',
        'quantity_base', 'landed_cost_per_unit', 'landed_cost_per_unit_dzd', 'is_estimated', 'allocation_details',
        'calculated_at', 'calculated_by',
    ];

    protected $casts = [
        'version' => 'integer',
        'is_current' => 'boolean',
        'product_cost' => 'decimal:6',
        'expenses_total' => 'decimal:6',
        'total_landed_cost' => 'decimal:6',
        'quantity_base' => 'decimal:6',
        'landed_cost_per_unit' => 'decimal:6',
        'landed_cost_per_unit_dzd' => 'decimal:6',
        'is_estimated' => 'boolean',
        'allocation_details' => 'array', // une entree par depense : identifiant, code, categorie, part
        'calculated_at' => 'datetime',
    ];

    public function scopeCurrent(Builder $query): void
    {
        $query->where($query->qualifyColumn('is_current'), true);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class, 'purchase_item_id');
    }

    public function calculatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'calculated_by');
    }
}
