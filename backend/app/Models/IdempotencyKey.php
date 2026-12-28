<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;

/** Trace d'une saisie deja recue. Voir OnceOnly. */
class IdempotencyKey extends Model
{
    use BelongsToWorkspace, HasUuid, MassPrunable;

    /** Une saisie gardee sur un telephone peut attendre longtemps sa connexion. */
    private const KEPT_DAYS = 180;

    public const UPDATED_AT = null;

    protected $fillable = ['workspace_id', 'user_id', 'key', 'fingerprint', 'record_id'];

    public function prunable(): Builder
    {
        return static::withoutGlobalScope('workspace')->where('created_at', '<', now()->subDays(self::KEPT_DAYS));
    }
}
