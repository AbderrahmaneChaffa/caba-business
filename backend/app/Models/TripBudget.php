<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Part du budget d'un voyage reservee a une categorie de depenses, en dinars.
 */
class TripBudget extends Model
{
    use BelongsToWorkspace, RecordsAudit, \App\Models\Concerns\HasUuid;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['workspace_id', 'trip_id', 'expense_category_id', 'budgeted_amount', 'notes'];

    protected $casts = ['budgeted_amount' => 'decimal:6'];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }
}
