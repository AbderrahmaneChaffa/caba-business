<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Un appel au service d'IA : qui, combien, avec quel resultat. Jamais le texte ni l'image envoyes. */
class AiUsageLog extends Model
{
    use BelongsToWorkspace, Concerns\HasUuid;

    protected $fillable = [
        'workspace_id', 'user_id', 'operation', 'model', 'input_tokens', 'output_tokens', 'total_tokens',
        'estimated_cost', 'duration_ms', 'status', 'error_message', 'request_metadata',
    ];

    protected $casts = ['request_metadata' => 'array'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
