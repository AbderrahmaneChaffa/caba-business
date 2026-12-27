<?php

namespace App\AI;

use RuntimeException;

/** Le service n'a pas repondu utilement. Le motif est destine au journal, jamais a l'utilisateur. */
class ModelUnavailable extends RuntimeException
{
    public function __construct(
        public readonly string $reason,
        public readonly string $model,
        /** Jetons deja consommes par une reponse inutilisable. */
        public readonly int $inputTokens = 0,
        public readonly int $outputTokens = 0,
    ) {
        parent::__construct($reason);
    }
}
