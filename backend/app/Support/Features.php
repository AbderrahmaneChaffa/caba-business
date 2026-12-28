<?php

namespace App\Support;

use App\AI\LanguageModel;
use App\Models\SystemSetting;

/**
 * Etat des fonctions annoncees (config/features.php). Le reste de l'application le demande ici, au lieu de
 * verifier elle-meme une cle ou un reglage.
 */
final class Features
{
    public const AVAILABLE = 'available';

    /** Coupee par l'administration, le temps d'un incident. */
    public const DISABLED = 'disabled';

    /** Prevue : pas encore developpee, ou service exterieur pas encore branche. */
    public const COMING_SOON = 'coming_soon';

    /** @return array<string, self::AVAILABLE|self::DISABLED|self::COMING_SOON> */
    public static function all(): array
    {
        $ai = self::artificialIntelligence();

        return array_map(fn (array $feature) => match (true) {
            !$feature['developed'] => self::COMING_SOON,
            ($feature['needs'] ?? null) === 'ai' => $ai,
            ($feature['needs'] ?? null) === 'market' => SystemSetting::current()['market_open'] ? self::AVAILABLE : self::COMING_SOON,
            default => self::AVAILABLE,
        }, config('features'));
    }

    /** @return self::AVAILABLE|self::DISABLED|self::COMING_SOON */
    public static function artificialIntelligence(): string
    {
        return match (true) {
            !app(LanguageModel::class)->isConfigured() => self::COMING_SOON,
            !SystemSetting::current()['ai_enabled'] => self::DISABLED,
            default => self::AVAILABLE,
        };
    }
}
