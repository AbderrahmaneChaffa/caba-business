<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Exceptions\ApiException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Depense payee a quelqu'un d'autre que le fournisseur : billet, hotel, fret, douane. Rattachee a un achat,
 * elle ne pese que sur lui ; a un voyage, sur tous ses achats ; a aucun des deux, c'est un frais general.
 *
 * Seule une depense approuvee compte. Son taux est recopie ici, comme pour un achat.
 */
class Expense extends Model
{
    use BelongsToWorkspace, HasFactory, RecordsAudit, SoftDeletes, Concerns\HasUuid;

    /**
     * Repartitions possibles. « none » : la depense compte dans les charges, pas dans le cout des produits.
     * « A parts egales par piece » donne le meme resultat que « selon la quantite ».
     */
    public const METHODS = ['proportional_value', 'proportional_quantity', 'proportional_weight', 'proportional_volume', 'manual', 'none'];

    public const STATUSES = ['submitted', 'approved', 'rejected', 'cancelled'];

    protected $attributes = ['status' => 'submitted', 'allocation_type' => 'none', 'is_estimated' => false];

    protected $fillable = [
        'workspace_id',
        'trip_id',
        'purchase_id',
        'expense_category_id',
        'currency_id',
        'exchange_rate_id',
        'exchange_rate',
        'rate_origin',
        'code',
        'vendor',
        'vendor_invoice_number',
        'expense_date',
        'amount',
        'amount_dzd',
        'is_estimated',
        'allocation_type',
        'allocation_rules',
        'status',
        'notes',
        'created_by',
        'approved_by',
        'approved_at',
        'rejected_by',
        'rejected_at',
        'rejection_reason',
        'cancelled_by',
        'cancelled_at',
        'cancel_reason',
    ];

    protected $casts = [
        'expense_date' => 'date',
        'amount' => 'decimal:6',
        'exchange_rate' => 'decimal:8',
        'amount_dzd' => 'decimal:6',
        'is_estimated' => 'boolean',
        'allocation_rules' => 'array',
        'approved_at' => 'datetime',
        'rejected_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function scopeApproved(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), 'approved');
    }

    /** Approuvees, mais dont la part de chaque produit ne peut pas encore etre calculee. */
    public function scopeUnallocated(Builder $query): void
    {
        $query->approved()->whereNotNull($query->qualifyColumn('allocation_issue'));
    }

    public function ensureStatus(string ...$allowed): void
    {
        if (!in_array($this->status, $allowed, true)) {
            throw new ApiException(409, 'INVALID_TRANSITION', "This action is not available for an expense that is {$this->status}.");
        }
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class)->withTrashed();
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class)->withTrashed();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function rejectedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'rejected_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(ExpenseAllocation::class);
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(Document::class, 'related');
    }
}
