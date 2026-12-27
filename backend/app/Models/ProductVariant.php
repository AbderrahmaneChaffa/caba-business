<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Declinaison d'un produit (couleur, taille). Les unites et conditionnements sont ceux du produit.
 */
class ProductVariant extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit, SoftDeletes;

    protected $fillable = [
        'code',
        'barcode',
        'name',
        'attributes',
        'is_active',
    ];

    protected $attributes = [
        'attributes' => '{}',
    ];

    protected $casts = [
        'attributes' => 'array',
        'is_active' => 'boolean',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
