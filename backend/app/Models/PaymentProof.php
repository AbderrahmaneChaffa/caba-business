<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Concerns\RecordsAudit;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Paiement d'un abonnement : l'offre et la periode demandees, le montant calcule par le serveur, le
 * justificatif du virement, puis la decision de l'administration.
 *
 * SubscriptionService est seul a faire changer l'etat d'un paiement.
 */
class PaymentProof extends Model
{
    use BelongsToWorkspace, HasFactory, HasUuid, RecordsAudit;

    /** En attente du virement ou de sa verification, ou refuse et a corriger */
    public const OPEN = ['pending', 'rejected'];

    protected $guarded = [];

    protected $hidden = ['file_path', 'metadata'];

    protected $casts = [
        'amount' => 'decimal:6',
        'price' => 'decimal:6',
        'credit' => 'decimal:6',
        'received_amount' => 'decimal:6',
        'paid_on' => 'date:Y-m-d',
        'reviewed_at' => 'datetime',
        'period_starts_at' => 'immutable_datetime',
        'period_ends_at' => 'immutable_datetime',
        'credited_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function fromPlan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'from_plan_id');
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    /** Periodes payees qui ne sont ni finies, ni deja reprises en deduction. */
    public function scopeRunning(Builder $query): void
    {
        $query->where('status', 'approved')->whereNull('credited_at')->where('period_ends_at', '>', now());
    }

    /** Etat affiche : un paiement en attente se distingue par la presence de son justificatif. */
    public function state(): string
    {
        return $this->status === 'pending' ? ($this->file_path ? 'in_review' : 'awaiting_proof') : $this->status;
    }

    /** @return array<string, mixed> */
    public function summary(): array
    {
        return [
            ...$this->only(['id', 'number', 'billing_cycle', 'price', 'credit', 'amount', 'currency', 'reference', 'file_name', 'mime_type', 'rejection_reason', 'period_starts_at', 'period_ends_at', 'created_at', 'reviewed_at']),
            'paid_on' => $this->paid_on?->toDateString(),
            'status' => $this->state(),
            'plan' => $this->plan->only(['id', 'slug', 'name']),
            'from_plan' => $this->fromPlan?->only(['id', 'slug', 'name']),
        ];
    }
}
