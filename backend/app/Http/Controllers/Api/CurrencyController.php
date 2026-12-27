<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CurrencyResource;
use App\Models\Currency;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * Devises communes, en lecture seule, et devises ajoutees par l'espace.
 */
class CurrencyController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return CurrencyResource::collection(Currency::orderBy('sort_order')->orderBy('code')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules('required'));

        $currency = Currency::create([...$data, 'is_custom' => true, 'is_base' => false, 'sort_order' => 100]);

        return (new CurrencyResource($currency->refresh()))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $currency): CurrencyResource
    {
        $currency = Currency::findOrFail($currency);
        $data = $request->validate($this->rules('sometimes', $currency->id));

        // Les documents passes portent ce code
        if (isset($data['code']) && $data['code'] !== $currency->code) {
            References::forbid($currency, 'The code of a currency already in use cannot be changed.');
        }

        $currency->update($data);

        return new CurrencyResource($currency);
    }

    public function destroy(Workspace $workspace, string $currency): Response
    {
        $currency = Currency::findOrFail($currency);
        References::forbid($currency, 'This currency is in use. Deactivate it instead.');
        $currency->delete();

        return response()->noContent();
    }

    private function rules(string $presence, ?string $ignoredId = null): array
    {
        return [
            'code' => [$presence, 'string', 'regex:/^[A-Z]{3}$/', InWorkspace::uniqueAmongVisible('currencies', 'code', $ignoredId)],
            'name' => [$presence, 'string', 'max:100'],
            'symbol' => ['nullable', 'string', 'max:10'],
            'decimal_places' => ['sometimes', 'integer', 'min:0', 'max:4'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
