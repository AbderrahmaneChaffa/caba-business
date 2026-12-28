<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SaleResource;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\SaleReturnService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Retours d'une vente. Chaque reponse est la vente entiere : son solde et sa marge viennent de changer. */
class SaleReturnController extends Controller
{
    public function __construct(private readonly SaleReturnService $returns)
    {
    }

    public function store(Request $request, Workspace $workspace, string $sale): JsonResponse
    {
        $sale = $this->once($request, Sale::class, fn () => $this->returns->create($sale, $this->validated($request), $request->user()));

        return SaleResource::detailed($sale)->response()->setStatusCode(201);
    }

    public function cancel(Request $request, Workspace $workspace, string $sale, string $return): SaleResource
    {
        $reason = $request->validate(['reason' => ['required', 'string', 'max:500']])['reason'];

        return SaleResource::detailed($this->returns->cancel($sale, $return, $reason, $request->user()));
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'return_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'reason' => ['required', Rule::in(SaleReturn::REASONS)],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', true)],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:200'],
            'items.*.sale_item_id' => ['required', 'uuid', 'distinct'],
            'items.*.unit_id' => ['nullable', 'uuid'],
            'items.*.quantity' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'items.*.restock' => ['sometimes', 'boolean'],
            'refund' => ['nullable', 'array'],
            'refund.payment_method_id' => ['required_with:refund', ...InWorkspace::shared('payment_methods')],
            'refund.amount' => ['required_with:refund', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'refund.reference' => ['nullable', 'string', 'max:150'],
        ]);

        // Reprendre de la marchandise et rendre de l'argent sont deux droits distincts
        if (($data['refund'] ?? null) && !$request->user()->currentWorkspaceMembership->role->hasPermissionTo('manage_sale_payments')) {
            throw new ApiException(403, 'ACCESS_DENIED', 'This action requires the following permission: manage_sale_payments');
        }

        return $data;
    }
}
