<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Plan;
use App\Models\Workspace;
use App\Models\WorkspaceInvitation;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Limites de l'offre souscrite. Sans abonnement, celles de l'offre gratuite s'appliquent.
 */
class PlanLimits
{
    /**
     * A appeler dans la transaction qui cree la ligne : l'espace est verrouille, deux creations
     * simultanees ne peuvent pas depasser la limite ensemble.
     */
    public function ensureRoomFor(string $limit, Builder $existing): void
    {
        $maximum = $this->maximum($limit);

        if ($maximum !== null && $existing->count() >= $maximum) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} records of this type ({$limit}).");
        }
    }

    /** Meme regle pour l'espace occupe par les fichiers joints. */
    public function ensureStorageFor(int $bytes): void
    {
        $maximum = $this->maximum('max_storage_mb');

        if ($maximum !== null && self::storageOf(CurrentWorkspace::id()) + $bytes > $maximum * 1024 * 1024) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} MB of files.");
        }
    }

    /** Octets occupes par les pieces jointes et les photos des produits. */
    public static function storageOf(string $workspaceId): int
    {
        return (int) DB::table('documents')->where('workspace_id', $workspaceId)->sum('file_size')
            + (int) DB::table('product_images')->where('workspace_id', $workspaceId)->sum('file_size');
    }

    /**
     * Places de l'equipe : membres actifs et invitations en attente. L'invitation en cours
     * d'acceptation occupe deja la sienne.
     */
    public function ensureSeat(string $workspaceId, ?WorkspaceInvitation $accepting = null): void
    {
        $workspace = $this->lock($workspaceId);
        $maximum = $this->read($workspace, 'max_users');

        if ($maximum !== null && $this->seatsUsed($workspace, $accepting) >= $maximum) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} people (max_users).");
        }
    }

    /** @return array{used: int, maximum: int|null} */
    public function seats(Workspace $workspace): array
    {
        return ['used' => $this->seatsUsed($workspace), 'maximum' => $this->read($workspace, 'max_users')];
    }

    /** Une seule creation limitee a la fois par espace, jusqu'a la fin de la transaction. */
    public function lock(string $workspaceId): Workspace
    {
        return Workspace::whereKey($workspaceId)->lock('for no key update')->firstOrFail();
    }

    private function seatsUsed(Workspace $workspace, ?WorkspaceInvitation $except = null): int
    {
        return $workspace->members()->where('status', 'active')->count()
            + $workspace->invitations()->usable()->whereKeyNot($except?->id)->count();
    }

    private function maximum(string $limit): ?int
    {
        return $this->read($this->lock(CurrentWorkspace::id()), $limit);
    }

    private function read(Workspace $workspace, string $limit): ?int
    {
        return $this->of($workspace)[$limit] ?? null;
    }

    /** @return array<string, int> */
    public function of(Workspace $workspace): array
    {
        return $this->plan($workspace)?->limits ?? [];
    }

    /** Fonction comprise dans l'offre ? */
    public function includes(Workspace $workspace, string $feature): bool
    {
        return (bool) $this->plan($workspace)?->hasFeature($feature);
    }

    /** @return list<string> fonctions comprises */
    public function features(Workspace $workspace): array
    {
        return array_keys(array_filter($this->plan($workspace)?->features ?? []));
    }

    private function plan(Workspace $workspace): ?Plan
    {
        return $workspace->currentSubscription?->plan ?? Plan::where('slug', config('billing.free_plan'))->first();
    }
}
