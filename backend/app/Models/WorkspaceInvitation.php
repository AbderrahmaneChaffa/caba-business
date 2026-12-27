<?php

namespace App\Models;

use App\Concerns\RecordsAudit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WorkspaceInvitation extends Model
{
    use HasFactory, RecordsAudit, \App\Models\Concerns\HasUuid;

    public const VALID_DAYS = 7;

    protected $fillable = [
        'workspace_id',
        'email',
        'role_id',
        'invited_by',
        'token',
        'status',
        'expires_at',
        'accepted_at',
    ];

    /** Le lien donne l'acces : il ne sort ni dans l'API ni dans le journal. */
    protected $hidden = ['token'];

    protected $casts = [
        'expires_at' => 'datetime',
        'accepted_at' => 'datetime',
    ];

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($invitation) {
            if (empty($invitation->token)) {
                $invitation->token = Str::random(64);
            }
            if (empty($invitation->expires_at)) {
                $invitation->expires_at = now()->addDays(self::VALID_DAYS);
            }
        });
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function invitedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by');
    }

    public function isPending(): bool
    {
        return $this->status === 'pending';
    }

    public function isAccepted(): bool
    {
        return $this->status === 'accepted';
    }

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }

    /** En attente, dans son delai, pour un espace qui existe encore. */
    public function scopeUsable(Builder $query): void
    {
        $query->where('status', 'pending')->where('expires_at', '>', now())->whereHas('workspace');
    }

    /**
     * Cree l'acces. Renvoie faux, sans rien changer, si l'invitation a deja servi ou si son delai est passe.
     */
    public function accept(User $user): bool
    {
        return DB::transaction(function () use ($user) {
            if (!self::usable()->whereKey($this->id)->lockForUpdate()->first()) {
                return false;
            }
            $this->update(['status' => 'accepted', 'accepted_at' => now()]);
            WorkspaceMember::create([
                'workspace_id' => $this->workspace_id,
                'user_id' => $user->id,
                'role_id' => $this->role_id,
                'status' => 'active',
                'joined_at' => now(),
            ]);

            return true;
        });
    }
}
