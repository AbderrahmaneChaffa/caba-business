<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Exceptions\ApiException;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Achat aupres d'un fournisseur, dans une seule devise. Les montants sont calcules par PurchaseService ;
 * le taux est recopie ici a l'enregistrement et ne depend plus de la table des taux.
 */
class Purchase extends Model
{
    use BelongsToWorkspace, HasFactory, RecordsAudit, SoftDeletes, \App\Models\Concerns\HasUuid;

    /** « partial » : une partie est arrivee en stock. Revenir a « ordered » annule les receptions. */
    public const TRANSITIONS = [
        'draft' => ['ordered', 'received', 'cancelled'],
        'ordered' => ['received', 'cancelled'],
        'partial' => ['received', 'ordered'],
        'received' => ['ordered'],
        'cancelled' => ['draft'],
    ];

    /** Un brouillon n'engage a rien et une annulation n'a plus d'effet : ni l'un ni l'autre ne compte. */
    public const COMMITTED = ['ordered', 'partial', 'received'];

    public $incrementing = false;

    protected $keyType = 'string';

    protected $attributes = ['status' => 'draft'];

    protected $fillable = [
        'workspace_id',
        'trip_id',
        'supplier_id',
        'code',
        'supplier_invoice_number',
        'status',
        'order_date',
        'expected_date',
        'received_date',
        'currency_id',
        'exchange_rate_id',
        'exchange_rate',
        'rate_origin',
        'subtotal',
        'discount_amount',
        'tax_amount',
        'shipping_cost',
        'other_charges',
        'total_amount',
        'total_amount_dzd',
        'paid_amount',
        'paid_amount_dzd',
        'balance_due',
        'balance_due_dzd',
        'notes',
        'created_by',
        'cancelled_at',
        'cancelled_by',
        'cancel_reason',
    ];

    protected $casts = [
        'order_date' => 'date',
        'expected_date' => 'date',
        'received_date' => 'date',
        'exchange_rate' => 'decimal:8',
        'subtotal' => 'decimal:6',
        'discount_amount' => 'decimal:6',
        'tax_amount' => 'decimal:6',
        'shipping_cost' => 'decimal:6',
        'other_charges' => 'decimal:6',
        'total_amount' => 'decimal:6',
        'total_amount_dzd' => 'decimal:6',
        'paid_amount' => 'decimal:6',
        'paid_amount_dzd' => 'decimal:6',
        'balance_due' => 'decimal:6',
        'balance_due_dzd' => 'decimal:6',
        'cancelled_at' => 'datetime',
    ];

    public function scopeCommitted(Builder $query): void
    {
        $query->whereIn($query->qualifyColumn('status'), self::COMMITTED);
    }

    /** Attendus, et pas encore entierement recus a la date prevue. */
    public function scopeLate(Builder $query, string $today): void
    {
        $query->whereIn($query->qualifyColumn('status'), ['ordered', 'partial'])->where($query->qualifyColumn('expected_date'), '<', $today);
    }

    public function isEditable(): bool
    {
        return in_array($this->status, ['draft', 'ordered'], true);
    }

    public function ensureEditable(): void
    {
        if (!$this->isEditable()) {
            throw new ApiException(409, 'PURCHASE_LOCKED', "A purchase that is {$this->status} can no longer be changed.");
        }
    }

    /** unpaid, partial ou paid. Un achat gratuit est regle. */
    public function paymentStatus(): string
    {
        return match (true) {
            BigDecimal::of($this->balance_due)->isZero() => 'paid',
            BigDecimal::of($this->paid_amount)->isZero() => 'unpaid',
            default => 'partial',
        };
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class)->withTrashed();
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed();
    }

    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseItem::class)->orderBy('sort_order');
    }

    public function receptions(): HasMany
    {
        return $this->hasMany(PurchaseReception::class)->orderBy('received_date')->orderBy('code');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PurchasePayment::class)->orderBy('payment_date')->orderBy('created_at');
    }

    /** Depenses propres a cet achat ; celles du voyage pesent aussi sur lui, par leurs parts. */
    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(Document::class, 'related');
    }
}
