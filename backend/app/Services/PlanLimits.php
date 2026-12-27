<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Plan;
use App\Models\Workspace;
use App\Support\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;

/**
 * Limites de l'offre souscrite. Sans abonnement en cours, celles de l'offre gratuite s'appliquent.
 */
class PlanLimits
{
    /**
     * A appeler dans la transaction qui cree la ligne : l'espace est verrouille, deux creations
     * simultanees ne peuvent pas depasser la limite ensemble.
     */
    public function ensureRoomFor(string $limit, Builder $existing): void
    {
        $workspace = Workspace::whereKey(CurrentWorkspace::id())->lockForUpdate()->firstOrFail();
        $plan = $workspace->currentSubscription?->plan ?? Plan::where('slug', 'free')->first();
        $maximum = $plan?->limits[$limit] ?? null;

        if ($maximum !== null && $existing->count() >= $maximum) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} records of this type ({$limit}).");
        }
    }
}
