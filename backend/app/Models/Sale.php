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
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Vente en dinars. Un brouillon n'engage a rien ; la confirmation sort les pieces du stock et fige leur
 * cout. Les montants sont calcules par SaleService, jamais par le client.
 */
class Sale extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, HasFactory, RecordsAudit, SoftDeletes;

    public const TRANSITIONS = [
        'draft' => ['confirmed'],
        'confirmed' => ['draft', 'cancelled'],
        'cancelled' => ['draft'],
    ];

    public const COMMITTED = ['confirmed'];

    protected $attributes = ['status' => 'draft', 'source' => 'internal'];

    protected $fillable = [
        'workspace_id', 'customer_id', 'warehouse_id', 'code', 'status', 'sale_date', 'due_date', 'currency_id', 'exchange_rate',
        'subtotal', 'discount_amount', 'tax_amount', 'shipping_cost', 'total_amount', 'total_amount_dzd', 'revenue',
        'paid_amount', 'paid_amount_dzd', 'balance_due', 'balance_due_dzd', 'returned_amount', 'returned_revenue', 'returned_cost',
        'total_cogs', 'gross_profit', 'notes', 'created_by', 'approved_by', 'approved_at', 'cancelled_at', 'cancelled_by', 'cancel_reason',
        'source',
    ];

    protected $casts = [
        'sale_date' => 'date',
        'due_date' => 'date',
        'exchange_rate' => 'decimal:8',
        'subtotal' => 'decimal:6',
        'discount_amount' => 'decimal:6',
        'tax_amount' => 'decimal:6',
        'shipping_cost' => 'decimal:6',
        'total_amount' => 'decimal:6',
        'total_amount_dzd' => 'decimal:6',
        'revenue' => 'decimal:6',
        'paid_amount' => 'decimal:6',
        'paid_amount_dzd' => 'decimal:6',
        'balance_due' => 'decimal:6',
        'balance_due_dzd' => 'decimal:6',
        'returned_amount' => 'decimal:6',
        'returned_revenue' => 'decimal:6',
        'returned_cost' => 'decimal:6',
        'total_cogs' => 'decimal:6',
        'gross_profit' => 'decimal:6',
        'approved_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function scopeCommitted(Builder $query): void
    {
        $query->whereIn($query->qualifyColumn('status'), self::COMMITTED);
    }

    public function isEditable(): bool
    {
        return $this->status === 'draft';
    }

    public function ensureEditable(): void
    {
        if (!$this->isEditable()) {
            throw new ApiException(409, 'SALE_LOCKED', "A sale that is {$this->status} can no longer be changed.");
        }
    }

    public function ensureConfirmed(): void
    {
        if ($this->status !== 'confirmed') {
            throw new ApiException(409, 'SALE_NOT_CONFIRMED', 'This operation requires a confirmed sale.');
        }
    }

    /** unpaid, partial, paid, ou refund_due quand c'est l'entreprise qui doit de l'argent. */
    public function paymentStatus(): string
    {
        $balance = BigDecimal::of($this->balance_due);

        return match (true) {
            $balance->isNegative() => 'refund_due',
            $balance->isZero() => 'paid',
            BigDecimal::of($this->paid_amount)->isZero() => 'unpaid',
            default => 'partial',
        };
    }

    /** « $today » est la date de l'entreprise. */
    public function isOverdue(string $today): bool
    {
        return $this->status === 'confirmed' && $this->due_date && $this->due_date->toDateString() < $today && BigDecimal::of($this->balance_due)->isPositive();
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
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
        return $this->hasMany(SaleItem::class)->orderBy('sort_order');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SalePayment::class)->orderBy('payment_date')->orderBy('created_at');
    }

    /** Facture en vigueur. Une facture annulee reste, mais ne bloque plus rien. */
    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class)->where('kind', 'invoice')->where('status', 'issued');
    }

    public function ensureNotInvoiced(): void
    {
        if ($this->invoice()->exists()) {
            throw new ApiException(409, 'HAS_INVOICE', 'Cancel the invoice of this sale first.');
        }
    }

    /** Commande Caba Market dont vient la vente. */
    public function marketOrder(): HasOne
    {
        return $this->hasOne(MarketOrder::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class)->orderBy('return_date')->orderBy('code');
    }
}
