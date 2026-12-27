<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Prix de vente d'un article, en dinars et pour une unite. « ended_at » vide : prix en vigueur. */
class ProductPrice extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $fillable = ['product_id', 'variant_id', 'unit_id', 'price', 'unit_cost_dzd', 'target_margin', 'rounding', 'created_by', 'ended_at'];

    protected $casts = [
        'price' => 'decimal:6',
        'unit_cost_dzd' => 'decimal:6',
        'target_margin' => 'decimal:2',
        'ended_at' => 'datetime',
    ];

    public function scopeCurrent(Builder $query): void
    {
        $query->whereNull($query->qualifyColumn('ended_at'));
    }

    public function scopeOf(Builder $query, string $product, ?string $variant): void
    {
        $query->where('product_id', $product)->where('variant_id', $variant);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
