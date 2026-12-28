<?php

namespace App\Support;

use App\Models\User;
use App\Models\Workspace;
use Closure;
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

    /** Hors de tout espace, comme au debut d'une requete. */
    public static function leave(): void
    {
        app()->forgetInstance('current_workspace_id');
        app()->forgetInstance('current_workspace');
        app()->forgetInstance('market_visitor');
    }

    /**
     * Visiteur de Caba Market : la base ne lui donne que ce qui est publie (RowSecurity::publish). Acheteur dans
     * son compte : seulement ses commandes et ses adresses.
     */
    public static function enterMarket(?User $buyer = null): void
    {
        self::leave();
        app()->instance('market_visitor', $buyer ? DatabaseGuard::BUYER . $buyer->id : DatabaseGuard::MARKET);
    }

    /** Portee envoyee a la base, hors de tout espace. */
    public static function marketScope(): ?string
    {
        return app()->bound('market_visitor') && !self::idOrNull() ? app('market_visitor') : null;
    }

    public static function isMarketVisitor(): bool
    {
        return self::marketScope() !== null;
    }

    /**
     * Travaille dans un espace choisi par l'application (commande d'un visiteur, tache planifiee), puis
     * revient ou l'on etait.
     *
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public static function within(Workspace $workspace, Closure $work): mixed
    {
        return self::elsewhere($work, ['current_workspace_id' => $workspace->id, 'current_workspace' => $workspace]);
    }

    /**
     * Regarde toute la plateforme, le temps d'une verification qui ne revele rien : une adresse web deja prise,
     * par exemple. Ce qui est lu ici ne doit jamais etre renvoye.
     *
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public static function everywhere(Closure $work): mixed
    {
        return self::elsewhere($work, []);
    }

    /** @param  array<string, mixed>  $context */
    private static function elsewhere(Closure $work, array $context): mixed
    {
        $keys = array_filter(['current_workspace_id', 'current_workspace', 'market_visitor'], fn (string $key) => app()->bound($key) && app()->isShared($key));
        $before = array_combine($keys, array_map(app(...), $keys));
        self::leave();
        array_walk($context, fn (mixed $value, string $key) => app()->instance($key, $value));

        try {
            return $work();
        } finally {
            self::leave();
            array_walk($before, fn (mixed $value, string $key) => app()->instance($key, $value));
        }
    }
}
