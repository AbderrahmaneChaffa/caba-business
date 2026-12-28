<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Changement d'etat d'une commande : qui, quand, pourquoi. Jamais modifie ensuite. */
class MarketOrderEvent extends Model
{
    use BelongsToWorkspace, HasUuid;

    public const UPDATED_AT = null;

    protected $guarded = ['id', 'workspace_id'];

    protected $dateFormat = 'Y-m-d H:i:s.v';

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
