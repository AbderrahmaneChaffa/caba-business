<?php

namespace App\Models;

use App\Concerns\RecordsAudit;
use App\Concerns\SharedReference;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Moyens de paiement communs, completes par chaque espace (Alipay, transfert, agent…). */
class PaymentMethod extends Model
{
    use HasFactory, RecordsAudit, SharedReference, \App\Models\Concerns\HasUuid;

    public const TYPES = ['cash', 'bank_transfer', 'card', 'mobile', 'other'];

    protected $fillable = [
        'workspace_id',
        'name',
        'type',
        'provider',
        'config',
        'is_active',
        'is_default',
        'sort_order',
    ];

    protected $casts = [
        'config' => 'array',
        'is_active' => 'boolean',
        'is_default' => 'boolean',
    ];

    public function purchasePayments(): HasMany
    {
        return $this->hasMany(PurchasePayment::class);
    }
}
