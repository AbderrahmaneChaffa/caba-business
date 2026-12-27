<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentMethodResource;
use App\Models\PaymentMethod;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * Moyens de paiement communs, en lecture seule, et moyens ajoutes par l'espace.
 */
class PaymentMethodController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return PaymentMethodResource::collection(PaymentMethod::orderBy('sort_order')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $method = PaymentMethod::create([...$request->validate($this->rules('required')), 'sort_order' => 100]);

        return (new PaymentMethodResource($method->refresh()))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $paymentMethod): PaymentMethodResource
    {
        $method = PaymentMethod::findOrFail($paymentMethod);
        $method->update($request->validate($this->rules('sometimes', $method->id)));

        return new PaymentMethodResource($method);
    }

    public function destroy(Workspace $workspace, string $paymentMethod): Response
    {
        $method = PaymentMethod::findOrFail($paymentMethod);
        References::forbid($method, 'This payment method is in use. Deactivate it instead.');
        $method->delete();

        return response()->noContent();
    }

    private function rules(string $presence, ?string $ignoredId = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:100', InWorkspace::uniqueAmongVisible('payment_methods', 'name', $ignoredId)],
            'type' => [$presence, Rule::in(PaymentMethod::TYPES)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
