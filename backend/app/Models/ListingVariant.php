<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Variante proposee dans une annonce. Sans prix a elle, elle a celui de l'annonce. */
class ListingVariant extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $attributes = ['is_active' => true, 'available' => 0];

    protected $guarded = ['id', 'workspace_id'];

    protected $hidden = ['available'];

    protected $casts = [
        'is_active' => 'boolean', 'position' => 'integer', 'price' => 'decimal:6', 'promo_price' => 'decimal:6',
        'quantity_left' => 'integer', 'available' => 'integer',
    ];

    public function listing(): BelongsTo
    {
        return $this->belongsTo(Listing::class);
    }
}
