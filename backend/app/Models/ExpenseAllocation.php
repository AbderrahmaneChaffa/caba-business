<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Part d'une depense portee par une ligne d'achat, en dinars, avec la base qui a servi au partage.
 * Ecrite par CostUpdater seulement ; la depense, elle, est suivie dans le journal d'audit.
 */
class ExpenseAllocation extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = ['expense_id', 'purchase_item_id', 'basis', 'allocated_amount', 'allocation_percentage'];

    protected $casts = [
        'basis' => 'decimal:6',
        'allocated_amount' => 'decimal:6',
        'allocation_percentage' => 'decimal:6',
    ];

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class, 'purchase_item_id');
    }
}
