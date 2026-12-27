<?php

namespace App\Notifications\Concerns;

/**
 * Nouvelles tentatives espacees : une panne passagere du serveur SMTP ne perd pas l'e-mail.
 *
 * Chaque echec est journalise par le worker. Apres le dernier, la tache reste dans failed_jobs et
 * peut etre relancee avec `php artisan queue:retry all`.
 */
trait RetriesDelivery
{
    public int $tries = 4;

    /** @return list<int> delais en secondes */
    public function backoff(): array
    {
        return [30, 120, 600];
    }
}
