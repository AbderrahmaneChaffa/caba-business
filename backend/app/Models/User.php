<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, HasRoles, \App\Models\Concerns\HasUuid;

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
    protected $keyType = 'uuid';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'workspace_id',
        'email',
        'password',
        'name',
        'avatar',
        'phone',
        'locale',
        'timezone',
        'email_verified_at',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'is_active',
        'last_login_at',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'email_verified_at' => 'datetime',
        'two_factor_recovery_codes' => 'array',
        'is_active' => 'boolean',
        'last_login_at' => 'datetime',
        'password' => 'hashed',
    ];

    /**
     * Get the workspace that owns the user (if any).
     */
    public function workspace()
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * Get the workspaces the user is a member of.
     */
    public function workspaces()
    {
        return $this->belongsToMany(Workspace::class, 'workspace_members')
            ->withPivot(['role_id', 'status', 'joined_at'])
            ->withTimestamps();
    }

    /**
     * Get the workspace memberships for the user.
     */
    public function workspaceMemberships()
    {
        return $this->hasMany(WorkspaceMember::class);
    }

    /**
     * Get the active workspace membership.
     */
    public function activeWorkspaceMembership()
    {
        return $this->workspaceMemberships()
            ->where('status', 'active')
            ->whereHas('workspace', fn($q) => $q->where('is_active', true));
    }

    /**
     * Scope a query to only include active users.
     */
    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    /**
     * Check if user has verified email.
     */
    public function hasVerifiedEmail(): bool
    {
        return !is_null($this->email_verified_at);
    }

    /**
     * Mark email as verified.
     */
    public function markEmailAsVerified(): void
    {
        $this->forceFill(['email_verified_at' => now()])->save();
    }

    /**
     * Send email verification notification.
     */
    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new \App\Notifications\VerifyEmail);
    }

    /**
     * Get the user's current workspace membership (set by middleware).
     */
    public function getCurrentWorkspaceMembershipAttribute()
    {
        return $this->attributes['currentWorkspaceMembership'] ?? null;
    }

    /**
     * Get the user's current workspace (set by middleware).
     */
    public function getCurrentWorkspaceAttribute()
    {
        return $this->attributes['currentWorkspace'] ?? null;
    }

    /**
     * Check if user is super admin (owner of any workspace).
     */
    public function isSuperAdmin(): bool
    {
        return $this->workspaceMemberships()
            ->where('role_id', fn($q) => $q->select('id')->from('roles')->where('name', 'owner'))
            ->exists();
    }
}