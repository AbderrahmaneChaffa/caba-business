<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Demande du support pour lire les donnees d'un espace. Rien n'est lisible sans l'accord du
 * commercant, et l'accord ne dure que quelques heures.
 */
class SupportAccess extends Model
{
    use HasUuid;

    public const HOURS = 24;

    protected $guarded = [];

    protected $casts = ['decided_at' => 'datetime', 'expires_at' => 'datetime'];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class)->withTrashed();
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function scopeUsable(Builder $query): Builder
    {
        return $query->where('status', 'approved')->where('expires_at', '>', now());
    }

    /** Un accord dont le delai est passe est termine, meme si personne ne l'a ferme. */
    public function state(): string
    {
        return $this->status === 'approved' && $this->expires_at->isPast() ? 'closed' : $this->status;
    }

    /** @return array<string, mixed> */
    public function summary(): array
    {
        return [
            'id' => $this->id,
            'reason' => $this->reason,
            'status' => $this->state(),
            'requested_by' => $this->requester->name,
            'decided_by' => $this->decider?->name,
            'decided_at' => $this->decided_at,
            'expires_at' => $this->expires_at,
            'created_at' => $this->created_at,
        ];
    }
}
