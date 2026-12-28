<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

class AuditLog extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    /** Fiches suivies. Leurs lignes (articles, parts, conditionnements) sont enregistrees mais pas listees ici. */
    public const TYPES = [
        'trip' => 'trip',
        'purchase' => 'purchase',
        PurchasePayment::class => 'payment',
        PurchaseReception::class => 'reception',
        InventoryAdjustment::class => 'adjustment',
        InventoryTransfer::class => 'transfer',
        Warehouse::class => 'warehouse',
        'customer' => 'customer',
        'sale' => 'sale',
        SalePayment::class => 'salePayment',
        SaleReturn::class => 'saleReturn',
        'invoice' => 'invoice',
        ProductPrice::class => 'price',
        'expense' => 'expense',
        'currency_exchange' => 'exchange',
        ExchangeRate::class => 'rate',
        'supplier' => 'supplier',
        'product' => 'product',
        Document::class => 'document',
        ProductCategory::class => 'category',
        ExpenseCategory::class => 'category',
        Unit::class => 'unit',
        Currency::class => 'currency',
        PaymentMethod::class => 'paymentMethod',
        WorkspaceMember::class => 'member',
        WorkspaceInvitation::class => 'invitation',
        Role::class => 'role',
        Subscription::class => 'subscription',
        PaymentProof::class => 'subscriptionPayment',
        Store::class => 'store',
        Listing::class => 'listing',
        'workspace' => 'workspace',
    ];

    // L'ordre des evenements d'une meme seconde compte
    protected $dateFormat = 'Y-m-d H:i:s.u';

    protected $fillable = [
        'workspace_id',
        'user_id',
        'event',
        'auditable_type',
        'auditable_id',
        'old_values',
        'new_values',
        'changed_attributes',
        'ip_address',
        'user_agent',
    ];

    protected $casts = [
        'old_values' => 'array',
        'new_values' => 'array',
        'changed_attributes' => 'array',
    ];

    /**
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     */
    public static function record(Model $model, string $event, array $old, array $new): void
    {
        $workspaceId = $model instanceof Workspace ? $model->id : $model->workspace_id;
        // Ni technique, ni secret : un attribut masque dans l'API l'est aussi ici
        $ignored = ['id', 'workspace_id', 'created_at', 'updated_at', 'deleted_at', ...$model->getHidden()];
        $old = Arr::except($old, $ignored);
        $new = Arr::except($new, $ignored);

        // Une ligne commune a tous les espaces n'entre dans le journal d'aucun
        if (!$workspaceId || ($event === 'updated' && !$new)) {
            return;
        }

        self::create([
            'workspace_id' => $workspaceId,
            'user_id' => Auth::id(),
            'event' => $event,
            'auditable_type' => $model->getMorphClass(),
            'auditable_id' => $model->getKey(),
            'old_values' => $old ?: null,
            'new_values' => $new ?: null,
            'changed_attributes' => $event === 'updated' ? array_keys($new) : null,
            'ip_address' => request()->ip(),
            'user_agent' => Str::limit((string) request()->userAgent(), 180) ?: null,
        ]);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function auditable(): MorphTo
    {
        return $this->morphTo();
    }
}
