<?php

namespace App\Models;

use App\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Journal de la plateforme : connexions et securite, actions du SuperAdmin, pannes. La base refuse
 * toute modification ou suppression d'une ligne.
 */
class PlatformLog extends Model
{
    use HasUuid;

    public const SECURITY = 'security';

    public const ADMIN = 'admin';

    public const SYSTEM = 'system';

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected $casts = ['details' => 'array', 'created_at' => 'datetime'];

    protected $dateFormat = 'Y-m-d H:i:s.u';

    /**
     * @param  array<string, mixed>  $details  jamais de mot de passe, de code ni de jeton
     */
    public static function record(
        string $category,
        string $event,
        ?Model $target = null,
        array $details = [],
        ?string $reason = null,
        ?User $by = null,
    ): self {
        $workspace = match (true) {
            $target instanceof Workspace => $target->id,
            $target instanceof Subscription, $target instanceof SupportAccess, $target instanceof PaymentProof, $target instanceof Store, $target instanceof Listing, $target instanceof MarketCase => $target->workspace_id,
            default => null,
        };

        return self::create([
            'category' => $category,
            'event' => $event,
            'user_id' => $by?->id ?? request()->user()?->id,
            'workspace_id' => $workspace,
            'target_type' => $target ? class_basename($target) : null,
            'target_id' => $target?->getKey(),
            'label' => match (true) {
                $target instanceof User => $target->email,
                $target instanceof Subscription, $target instanceof SupportAccess, $target instanceof PaymentProof => $target->workspace?->name,
                $target instanceof Announcement => $target->title['fr'] ?? null,
                $target instanceof Listing => $target->title,
                $target instanceof MarketCase => $target->subject,
                $target instanceof MarketCategory => $target->name['fr'] ?? null,
                default => $target?->name,
            },
            'reason' => $reason,
            'details' => $details ?: null,
            'ip_address' => request()->ip(),
            'user_agent' => mb_substr((string) request()->userAgent(), 0, 191) ?: null,
        ]);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class)->withTrashed();
    }
}
