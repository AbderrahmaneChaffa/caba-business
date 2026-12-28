<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PlatformHealth;
use Illuminate\Http\JsonResponse;

/** Pour Docker et pour un service de surveillance exterieur. Publique : aucun detail, aucune version. */
class HealthController extends Controller
{
    public function __construct(private readonly PlatformHealth $health)
    {
    }

    /** L'application peut-elle repondre ? */
    public function show(): JsonResponse
    {
        return $this->answer($this->health->isServing());
    }

    /** Tout va-t-il bien, sauvegardes et taches de fond comprises ? Le detail est dans l'administration. */
    public function watch(): JsonResponse
    {
        return $this->answer($this->health->problems() === []);
    }

    private function answer(bool $isFine): JsonResponse
    {
        return response()->json(['status' => $isFine ? 'ok' : 'failing', 'timestamp' => now()->toISOString()], $isFine ? 200 : 503);
    }
}
