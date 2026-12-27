<?php

namespace App\AI;

/** Reponse d'un modele. « data » n'est pas de confiance : tout s'y verifie avant usage. */
final readonly class Completion
{
    /** @param  array<string, mixed>  $data */
    public function __construct(
        public array $data,
        public string $model,
        public int $inputTokens,
        public int $outputTokens,
    ) {
    }
}
