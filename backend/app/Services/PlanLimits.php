<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Document;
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
        $maximum = $this->maximum($limit);

        if ($maximum !== null && $existing->count() >= $maximum) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} records of this type ({$limit}).");
        }
    }

    /** Meme regle pour l'espace occupe par les fichiers joints. */
    public function ensureStorageFor(int $bytes): void
    {
        $maximum = $this->maximum('max_storage_mb');

        if ($maximum !== null && Document::sum('file_size') + $bytes > $maximum * 1024 * 1024) {
            throw new ApiException(403, 'QUOTA_EXCEEDED', "Your plan allows {$maximum} MB of files.");
        }
    }

    private function maximum(string $limit): ?int
    {
        $workspace = Workspace::whereKey(CurrentWorkspace::id())->lock('for no key update')->firstOrFail();
        $plan = $workspace->currentSubscription?->plan ?? Plan::where('slug', 'free')->first();

        return $plan?->limits[$limit] ?? null;
    }
}
