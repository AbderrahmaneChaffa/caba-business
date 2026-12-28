<?php

namespace App\Models;

use App\Concerns\RecordsAudit;
use App\Models\Concerns\HasUuid;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Contrat d'un espace : une ligne, mise a jour quand l'offre ou la periode change. L'historique des
 * periodes achetees est dans les paiements (PaymentProof).
 *
 * trial, active : tout fonctionne ; past_due (periode finie et impayee), expired (essai fini) : lecture
 * seule ; cancelled : resilie par l'administration, l'espace est ferme.
 */
class Subscription extends Model
{
    use HasFactory, HasUuid, RecordsAudit;

    protected $guarded = [];

    protected $hidden = ['metadata'];

    protected $casts = [
        'amount' => 'decimal:6',
        'trial_ends_at' => 'datetime',
        'starts_at' => 'datetime',
        'ends_at' => 'immutable_datetime',
        'cancelled_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function nextPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'next_plan_id');
    }

    /** Dernier jour ou un abonnement paye, mais non renouvele, fonctionne encore. */
    public function graceEndsAt(): ?CarbonImmutable
    {
        return $this->status === 'active' && $this->ends_at && !$this->plan->isFree()
            ? $this->ends_at->addDays(config('billing.grace_days'))
            : null;
    }
}
