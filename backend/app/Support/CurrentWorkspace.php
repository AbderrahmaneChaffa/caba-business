<?php

namespace App\Support;

use LogicException;

/**
 * Espace de travail de la requete en cours, etabli et verifie par ResolveTenant.
 */
final class CurrentWorkspace
{
    /**
     * Sans espace connu, une requete sur des donnees d'entreprise doit echouer, pas tout renvoyer.
     */
    public static function id(): string
    {
        return self::idOrNull()
            ?? throw new LogicException('Aucun espace de travail etabli : acces aux donnees refuse.');
    }

    public static function idOrNull(): ?string
    {
        return app('current_workspace_id') ?: null;
    }
}
