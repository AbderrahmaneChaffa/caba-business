<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Workspace extends Model
{
    use HasFactory, SoftDeletes, \App\Models\Concerns\HasUuid;

    /**
     * Indicates if the IDs are auto-incrementing.
     *
     * @var bool
     */
    public $incrementing = false;

    /**
     * The "type" of the auto-incrementing ID.
     *
     * @var string
     */
    protected $keyType = 'string';

    protected $fillable = [
        'name',
        'slug',
        'description',
        'logo',
        'default_currency',
        'default_locale',
        'timezone',
        'features',
        'limits',
        'status',
        'trial_ends_at',
        'owner_id',
    ];

    protected $casts = [
        'features' => 'array',
        'limits' => 'array',
        'trial_ends_at' => 'datetime',
        'deleted_at' => 'datetime',
    ];

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(WorkspaceMember::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'workspace_members')
            ->withPivot(['role_id', 'status', 'joined_at'])
            ->withTimestamps();
    }

    public function settings(): HasMany
    {
        return $this->hasMany(WorkspaceSetting::class);
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(WorkspaceInvitation::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /**
     * Contrat de l'espace, quel que soit son etat : fini ou impaye, il dit encore de quelle offre il s'agit.
     */
    public function currentSubscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latest('starts_at')->latest('created_at');
    }

    public function plan()
    {
        return $this->currentSubscription?->plan;
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active')->whereNull('deleted_at');
    }

    public function isTrial(): bool
    {
        return $this->status === 'trial' && $this->trial_ends_at && $this->trial_ends_at->isFuture();
    }

    public function isActive(): bool
    {
        return $this->status === 'active' && !$this->deleted_at;
    }

    /**
     * Ce que l'espace permet : « full », « read_only » (essai fini ou periode impayee : consulter et
     * exporter) ou « closed » (suspendu, desactive ou resilie par l'administration).
     *
     * @return 'full'|'read_only'|'closed'
     */
    public function access(): string
    {
        if ($this->deleted_at || !in_array($this->status, ['active', 'trial'], true)) {
            return 'closed';
        }

        return match ($this->currentSubscription?->status) {
            'cancelled' => 'closed',
            'expired', 'past_due' => 'read_only',
            default => $this->isActive() || $this->isTrial() ? 'full' : 'read_only',
        };
    }
}