<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Signalement (lu par l'administration seule) ou reclamation d'un acheteur sur sa commande. Voir CaseService. */
class MarketCase extends Model
{
    use BelongsToWorkspace, HasUuid;

    public const REPORT_REASONS = ['prohibited', 'counterfeit', 'misleading', 'offensive', 'scam', 'other'];

    public const CLAIM_REASONS = ['not_received', 'damaged', 'wrong_item', 'not_as_described', 'refund', 'other'];

    public const STATUSES = ['open', 'resolved', 'dismissed'];

    /** Reclamations pour une meme commande, l'une apres l'autre. */
    public const PER_ORDER = 3;

    protected $attributes = ['status' => 'open'];

    protected $guarded = ['id'];

    protected $casts = ['closed_at' => 'datetime'];

    protected $dateFormat = 'Y-m-d H:i:s.v';

    /** Dossiers de toutes les boutiques, tels que l'administration les liste. */
    public function scopeEverywhere(Builder $query): void
    {
        $query->withoutGlobalScope('workspace')->with('store')->withExists(['messages as is_answered' => fn ($messages) => $messages->where('author', 'merchant')]);
    }

    // L'administration lit un dossier hors de tout espace : la base garantit que ces liens restent dans le meme

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class)->withoutGlobalScope('workspace');
    }

    public function listing(): BelongsTo
    {
        return $this->belongsTo(Listing::class)->withoutGlobalScope('workspace');
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(MarketOrder::class)->withoutGlobalScope('workspace');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(MarketCaseMessage::class, 'case_id')->withoutGlobalScope('workspace')->orderBy('created_at')->orderBy('id');
    }

    /**
     * Echange tel que chacun le lit : qui parle, jamais le nom d'une personne de la boutique ou de l'administration.
     *
     * @return array<string, mixed>
     */
    public function thread(): array
    {
        return [
            ...$this->only(['reason', 'status', 'closed_by', 'decision', 'created_at', 'closed_at']),
            'messages' => [
                ['author' => 'buyer', 'body' => $this->message, 'at' => $this->created_at],
                ...$this->messages->map(fn (MarketCaseMessage $message) => ['author' => $message->author, 'body' => $message->body, 'at' => $message->created_at]),
            ],
        ];
    }
}
