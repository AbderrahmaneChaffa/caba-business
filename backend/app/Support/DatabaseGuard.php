<?php

namespace App\Support;

use Illuminate\Database\Connection;
use PDO;
use PDOException;
use WeakMap;

/**
 * Second verrou de l'isolation, tenu par PostgreSQL : une requete qui oublierait de filtrer par espace ne
 * verrait quand meme que les lignes de l'espace en cours (voir RowSecurity).
 *
 * Avant chaque requete, la base recoit l'espace courant, et la session prend un role sans privilege. Le
 * proprietaire des tables, lui, echappe a ces regles : il ne sert qu'a changer la structure (migrations).
 */
final class DatabaseGuard
{
    public const ROLE = 'caba_app';

    /** Hors d'un espace : connexion, administration de la plateforme, taches planifiees. */
    public const EVERYWHERE = '*';

    /** Visiteur de Caba Market : seulement ce qui est publie. */
    public const MARKET = 'market';

    /** Suivi de l'identifiant d'un compte : acheteur, qui ne voit que ses commandes et ses adresses. */
    public const BUYER = 'buyer:';

    private const OWNER = 'owner';

    private const STRUCTURE = '/(^|;)\s*(create|alter|drop|truncate|comment|grant|revoke|do)\b/i';

    /** @var WeakMap<PDO, string> dernier reglage envoye sur chaque connexion */
    private WeakMap $applied;

    /** @var WeakMap<Connection, true> */
    private WeakMap $watched;

    public function __construct()
    {
        $this->applied = new WeakMap;
        $this->watched = new WeakMap;
    }

    public function watch(Connection $connection): void
    {
        if ($connection->getDriverName() !== 'pgsql') {
            return;
        }
        // Reconnexion au milieu d'une requete : elle est relancee sans repasser par « beforeExecuting »
        if (isset($this->watched[$connection])) {
            $this->apply($connection, $this->current());

            return;
        }
        $this->watched[$connection] = true;
        $connection->beforeExecuting(fn (string $query, array $bindings, Connection $connection) => $this->apply(
            $connection,
            preg_match(self::STRUCTURE, $query) ? self::OWNER : $this->current(),
        ));
    }

    /** PostgreSQL annule aussi les reglages faits pendant une transaction annulee. */
    public function forget(Connection $connection): void
    {
        $pdo = $connection->getRawPdo();
        if ($pdo instanceof PDO) {
            unset($this->applied[$pdo]);
        }
    }

    private function current(): string
    {
        return CurrentWorkspace::idOrNull() ?? CurrentWorkspace::marketScope() ?? self::EVERYWHERE;
    }

    private function apply(Connection $connection, string $scope): void
    {
        $connection->reconnectIfMissingConnection();
        try {
            $this->send($connection->getPdo(), $scope);
        } catch (PDOException $e) {
            // Connexion perdue pendant l'attente d'une tache. Dans une transaction, tout est a refaire
            if ($connection->transactionLevel() > 0) {
                throw $e;
            }
            $connection->reconnect();
            $this->send($connection->getPdo(), $scope);
        }
    }

    private function send(PDO $pdo, string $scope): void
    {
        if (($this->applied[$pdo] ?? null) === $scope) {
            return;
        }
        $isOwner = $scope === self::OWNER;

        // Avant la migration qui pose ces regles dans la base, la session garde le role de la connexion
        $pdo->prepare(<<<'SQL'
            select set_config('app.workspace_id', ?, false),
                   set_config('role', case when to_regprocedure('public.app_workspace()') is null then 'none' else ? end, false)
            SQL)->execute([$isOwner ? self::EVERYWHERE : $scope, $isOwner ? 'none' : self::ROLE]);

        $this->applied[$pdo] = $scope;
    }
}
