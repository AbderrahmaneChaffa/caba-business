<?php

namespace App\Support;

use App\Models\WorkspaceSetting;

/** Marge visee et arrondi proposes par defaut pour un prix de vente. */
final class PriceSettings
{
    private const DEFAULTS = ['target_margin' => '30', 'rounding' => 'nearest_50'];

    /** @return array{target_margin: string, rounding: string} */
    public static function get(): array
    {
        $saved = WorkspaceSetting::where('workspace_id', CurrentWorkspace::id())->value('pricing_settings') ?? [];

        return [...self::DEFAULTS, ...array_intersect_key($saved, self::DEFAULTS)];
    }

    /** @param  array{target_margin?: string, rounding?: string}  $changes */
    public static function put(array $changes): void
    {
        $settings = WorkspaceSetting::firstOrNew(['workspace_id' => CurrentWorkspace::id()]);
        $settings->pricing_settings = [...self::get(), ...$changes];
        $settings->save();
    }
}
