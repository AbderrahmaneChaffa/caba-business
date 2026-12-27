<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Client de l'entreprise. Ce qu'il doit se calcule toujours depuis ses ventes. */
class Customer extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, HasFactory, RecordsAudit, SoftDeletes;

    protected $fillable = [
        'workspace_id', 'code', 'name', 'phone', 'email', 'address', 'city', 'tax_id', 'credit_limit', 'notes', 'is_active',
    ];

    protected $casts = [
        'credit_limit' => 'decimal:6',
        'is_active' => 'boolean',
    ];

    /** « balance » : reste a payer sur toutes ses ventes ; negatif si c'est l'entreprise qui lui doit. */
    public function scopeWithBalance(Builder $query): void
    {
        $sales = fn (string $select) => Sale::committed()->whereColumn('customer_id', 'customers.id')->selectRaw($select);

        $query->select('customers.*')
            ->selectSub($sales('coalesce(sum(balance_due), 0)::numeric(18, 6)'), 'balance')
            ->selectSub($sales('coalesce(sum(total_amount - returned_amount), 0)::numeric(18, 6)'), 'sales_total')
            ->selectSub($sales('count(*)'), 'sales_count')
            ->selectSub($sales('max(sale_date)'), 'last_sale_date');
    }

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }
}
