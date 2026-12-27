<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Lieu ou se trouve la marchandise. Un commercant qui n'en a qu'un n'a jamais a le nommer. */
class Warehouse extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid, HasFactory, RecordsAudit, SoftDeletes;

    protected $attributes = ['is_default' => false, 'is_active' => true];

    protected $fillable = [
        'workspace_id', 'code', 'name', 'address', 'city', 'manager_name', 'manager_phone', 'is_default', 'is_active',
    ];

    protected $casts = ['is_default' => 'boolean', 'is_active' => 'boolean'];

    public function batches(): HasMany
    {
        return $this->hasMany(InventoryBatch::class);
    }
}
