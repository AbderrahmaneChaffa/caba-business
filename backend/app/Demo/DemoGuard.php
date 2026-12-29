<?php

namespace App\Demo;

use RuntimeException;

/** Les donnees fictives n'existent qu'en local, en test et sur une installation de demonstration. */
final class DemoGuard
{
    /** Liste fermee : un environnement inconnu est traite comme la production. */
    public const ENVIRONMENTS = ['local', 'testing', 'demo'];

    public static function allows(): bool
    {
        return app()->environment(self::ENVIRONMENTS);
    }

    /** Installation qui ne contient que du fictif (SITE=demo). Ailleurs, ce qui touche toute la plateforme reste tel quel. */
    public static function isDemoSite(): bool
    {
        return app()->environment('demo');
    }

    public static function ensure(): void
    {
        if (!self::allows()) {
            throw new RuntimeException(self::refusal());
        }
    }

    public static function refusal(): string
    {
        return 'Refuse : les donnees de demonstration n\'existent pas dans l\'environnement « ' . app()->environment() . ' ».';
    }
}
