<?php

namespace App\Models;

use App\Concerns\BelongsToWorkspace;
use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;

/**
 * Notification d'un membre, dans un espace. Le texte se compose a l'affichage : « data » ne contient que des
 * faits, et seuls ceux que ce membre a le droit de consulter.
 */
class Notice extends Model
{
    use BelongsToWorkspace, HasUuid, MassPrunable;

    /** Evenement => permissions dont une suffit pour en etre prevenu, puis pour le relire. */
    public const EVENTS = [
        'expense_submitted' => ['approve_expenses'],
        'expense_decided' => ['view_expenses'],
        'late_customers' => ['manage_sale_payments'],
        'late_purchases' => ['receive_purchases'],
        'listing_status' => ['manage_listings'],
        'low_stock' => ['view_low_stock_alerts'],
        'market_claim' => ['manage_market_orders'],
        'market_order_cancelled' => ['manage_market_orders'],
        'market_order_received' => ['manage_market_orders'],
        'member_joined' => ['manage_users'],
        'support_requested' => ['manage_workspace'],
        'store_status' => ['manage_store'],
        'subscription' => ['manage_subscription'],
    ];

    /** Deja annonces par leur propre e-mail au proprietaire. */
    public const OWN_EMAIL = ['support_requested', 'subscription'];

    private const KEPT_DAYS = 180;

    public const UPDATED_AT = null;

    protected $table = 'notifications';

    protected $guarded = [];

    protected $casts = [
        'data' => 'array',
        'in_app' => 'boolean',
        'by_email' => 'boolean',
        'read_at' => 'datetime',
        'emailed_at' => 'datetime',
    ];

    /** @return list<string> */
    public static function eventsFor(Role $role): array
    {
        return array_keys(array_filter(self::EVENTS, fn (array $permissions) => $role->hasAnyPermission($permissions)));
    }

    /** Celles de ce membre, moins celles que son role ne lui permet plus de lire. */
    public function scopeReadableBy(Builder $query, WorkspaceMember $member): Builder
    {
        return $query->where('user_id', $member->user_id)->where('in_app', true)->whereIn('type', self::eventsFor($member->role));
    }

    public function prunable(): Builder
    {
        return static::withoutGlobalScope('workspace')->where('created_at', '<', now()->subDays(self::KEPT_DAYS));
    }
}
