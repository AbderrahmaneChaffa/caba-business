<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;

/**
 * Refus attendu par l'API : le client recoit un code stable, rien n'est journalise comme une panne.
 */
class ApiException extends Exception implements ShouldntReport
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        /** @var array<string, mixed> */
        public readonly array $details = [],
    ) {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'error' => [
                'code' => $this->errorCode,
                'message' => $this->getMessage(),
                ...$this->details,
            ],
        ], $this->status);
    }
}
