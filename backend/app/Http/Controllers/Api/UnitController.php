<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UnitResource;
use App\Models\Unit;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Support\References;
use Brick\Math\BigDecimal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * Unites communes, en lecture seule, et unites ajoutees par l'espace (sac, palette, rouleau…).
 */
class UnitController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return UnitResource::collection(Unit::orderBy('sort_order')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules('required'));
        $unit = Unit::create([...$data, 'sort_order' => 100]);

        return (new UnitResource($unit->refresh()))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $unit): UnitResource
    {
        $unit = Unit::findOrFail($unit);
        $data = $request->validate($this->rules('sometimes', $unit->id));

        // Changer le rapport d'une unite utilisee changerait des quantites deja saisies
        if ((isset($data['type']) && $data['type'] !== $unit->type)
            || (array_key_exists('base_factor', $data) && !$this->sameFactor($data['base_factor'], $unit->base_factor))) {
            References::forbid($unit, 'The type and factor of a unit already in use cannot be changed.');
        }

        $unit->update($data);

        return new UnitResource($unit);
    }

    public function destroy(Workspace $workspace, string $unit): Response
    {
        $unit = Unit::findOrFail($unit);
        References::forbid($unit, 'This unit is in use. Deactivate it instead.');
        $unit->delete();

        return response()->noContent();
    }

    private function sameFactor(mixed $new, ?string $current): bool
    {
        return $new === null || $current === null
            ? $new === $current
            : BigDecimal::of((string) $new)->isEqualTo($current);
    }

    private function rules(string $presence, ?string $ignoredId = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:100'],
            'symbol' => [$presence, 'string', 'max:20', InWorkspace::uniqueAmongVisible('units', 'symbol', $ignoredId)],
            'type' => [$presence, 'in:count,weight,volume,length,area'],
            // Rapport a l'unite de reference du type : piece, kg, litre, metre, metre carre
            'base_factor' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
