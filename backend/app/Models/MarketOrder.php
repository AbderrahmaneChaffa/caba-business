<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Commande passee sur Caba Market a une boutique. En attente, elle reserve ses pieces ; acceptee, elle a sa
 * vente. Ses changements d'etat passent tous par OrderService, et sont gardes dans « events ».
 */
class MarketOrder extends Model
{
    use BelongsToWorkspace, HasUuid;

    /** Ce que le commercant peut decider. « refunded » se deduit des retours et des remboursements de la vente. */
    public const NEXT = [
        'pending' => ['confirmed', 'refused'],
        'confirmed' => ['preparing', 'ready', 'shipped', 'delivered', 'cancelled'],
        'preparing' => ['ready', 'shipped', 'delivered', 'cancelled'],
        'ready' => ['shipped', 'delivered', 'cancelled'],
        'shipped' => ['delivered', 'cancelled'],
        'delivered' => [],
        'refused' => [],
        'cancelled' => [],
        'refunded' => [],
    ];

    /** Acceptee et pas encore remise. */
    public const OPEN = ['confirmed', 'preparing', 'ready', 'shipped'];

    protected $attributes = ['status' => 'pending', 'delivery_fee' => '0', 'platform_fee' => '0'];

    protected $guarded = ['id', 'workspace_id'];

    protected $casts = [
        'expires_at' => 'datetime',
        'wilaya' => 'integer',
        'subtotal' => 'decimal:6',
        'delivery_fee' => 'decimal:6',
        'total' => 'decimal:6',
        'platform_fee' => 'decimal:6',
    ];

    /** @return list<string> */
    public function nextStatuses(): array
    {
        return array_values(array_filter(self::NEXT[$this->status], fn (string $status) => $status !== 'shipped' || $this->fulfilment === 'delivery'));
    }

    /**
     * Etat du paiement, lu dans la vente : il n'est saisi qu'a un endroit. « failed » n'existera qu'avec un
     * paiement electronique.
     *
     * @return 'pending'|'partial'|'paid'|'refund_due'|'refunded'|null  null : plus rien n'est a payer
     */
    public function paymentState(): ?string
    {
        return match (true) {
            $this->status === 'pending' => 'pending',
            $this->status === 'refunded' => 'refunded',
            in_array($this->status, ['refused', 'cancelled'], true) => null,
            default => ($status = $this->sale->paymentStatus()) === 'unpaid' ? 'pending' : $status,
        };
    }

    /** Une reclamation porte sur une commande acceptee : avant, il suffit de l'annuler. */
    public function isClaimable(): bool
    {
        return $this->sale_id !== null && $this->claims->where('status', 'open')->isEmpty() && $this->claims->count() < MarketCase::PER_ORDER;
    }

    /** Remises a l'acheteur, mais pas encore payees : un livreur reverse souvent l'argent plus tard. */
    public function scopeToCollect(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), 'delivered')->whereHas('sale', fn (Builder $sale) => $sale->where('balance_due', '>', 0));
    }

    /** Commandes qui reservent encore des pieces. */
    public function scopePending(Builder $query): void
    {
        $query->where($query->qualifyColumn('status'), 'pending');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class)->withTrashed();
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
    }

    public function items(): HasMany
    {
        return $this->hasMany(MarketOrderItem::class, 'order_id')->orderBy('position');
    }

    /** Reclamations de l'acheteur, la derniere d'abord. */
    public function claims(): HasMany
    {
        return $this->hasMany(MarketCase::class, 'order_id')->orderByDesc('created_at')->orderBy('id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(MarketOrderEvent::class, 'order_id')->orderBy('created_at');
    }
}
