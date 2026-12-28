<?php

namespace App\Models;

use App\Demo\DemoAccounts;
use App\Notifications\ResetPassword;
use App\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable implements MustVerifyEmail, HasLocalePreference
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
    protected $keyType = 'string';

    /**
     * Contexte de la requete, pose par ResolveTenant. Proprietes PHP et non attributs Eloquent :
     * un attribut serait ecrit en base au prochain save().
     */
    public ?Workspace $currentWorkspace = null;

    public ?WorkspaceMember $currentWorkspaceMembership = null;

    /** Couts de revient et valeur du stock, dans l'espace de la requete. */
    public function seesCosts(): bool
    {
        return (bool) $this->currentWorkspaceMembership?->role->hasPermissionTo('manage_landed_costs');
    }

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
        'is_active',
        'last_login_at',
        'account',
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
        'two_factor_confirmed_at' => 'datetime',
        'is_super_admin' => 'boolean',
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
        $this->notify(new VerifyEmail);
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new ResetPassword($token));
    }

    /**
     * Langue des e-mails envoyes a cet utilisateur.
     */
    public function preferredLocale(): string
    {
        return $this->locale ?? config('app.locale');
    }

    /** Compte ouvert depuis Caba Market, qui ne travaille dans aucun espace. */
    public function isCustomer(): bool
    {
        return $this->account === 'customer';
    }

    /** Un acheteur qui ouvre un espace, ou en rejoint un, arrive desormais dans Caba Business. */
    public function becomeMerchant(): void
    {
        if ($this->isCustomer()) {
            $this->update(['account' => 'merchant']);
        }
    }

    /** Peut recevoir un e-mail de la plateforme. */
    public function hasMailbox(): bool
    {
        return $this->is_active && $this->hasVerifiedEmail() && self::isRealMailbox($this->email);
    }

    /** Aucune boite aux lettres n'existe pour les adresses de demonstration. */
    public static function isRealMailbox(string $email): bool
    {
        return !str_ends_with($email, '@' . DemoAccounts::DOMAIN);
    }

    /** Un secret prepare mais jamais confirme par un code n'est pas encore exige. */
    public function hasTwoFactor(): bool
    {
        return $this->two_factor_secret !== null && $this->two_factor_confirmed_at !== null;
    }
}
