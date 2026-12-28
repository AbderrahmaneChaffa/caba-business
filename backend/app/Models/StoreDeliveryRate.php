<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Model;

/** Tarif de livraison d'une boutique pour une wilaya. Sans tarif, la wilaya n'est pas livree. */
class StoreDeliveryRate extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, RecordsAudit;

    protected $guarded = ['id', 'workspace_id'];

    protected $casts = ['wilaya' => 'integer', 'fee' => 'decimal:6', 'days_min' => 'integer', 'days_max' => 'integer'];
}
