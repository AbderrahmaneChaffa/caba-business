<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PurchaseReceptionResource;
use App\Models\Purchase;
use App\Models\PurchaseReception;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\ReceptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PurchaseReceptionController extends Controller
{
    private const RELATIONS = ['warehouse', 'items.item.product.baseUnit', 'items.item.variant', 'createdBy', 'cancelledBy'];

    public function __construct(private readonly ReceptionService $receptions)
    {
    }

    public function index(Workspace $workspace, string $purchase): AnonymousResourceCollection
    {
        return $this->list(Purchase::findOrFail($purchase));
    }

    public function store(Request $request, Workspace $workspace, string $purchase): JsonResponse
    {
        $rules = [
            'received_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', true)],
            'notes' => ['nullable', 'string', 'max:1000'],
            'rest' => ['sometimes', 'in:later,missing'],
            'items' => ['sometimes', 'array', 'list', 'max:200'],
            'items.*.purchase_item_id' => ['required', 'uuid', 'distinct'],
            'items.*.unit_id' => ['nullable', 'uuid'],
            'items.*.quantity' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
        ];
        $purchase = $this->once($request, Purchase::class, fn () => $this->receptions->receive($purchase, $request->validate($rules), $request->user()));

        return $this->list($purchase)->response()->setStatusCode(201);
    }

    public function cancel(Request $request, Workspace $workspace, string $purchase, string $reception): AnonymousResourceCollection
    {
        $reason = $request->validate(['reason' => ['required', 'string', 'max:500']])['reason'];

        return $this->list($this->receptions->cancel($purchase, $reception, $reason, $request->user()));
    }

    private function list(Purchase $purchase): AnonymousResourceCollection
    {
        return PurchaseReceptionResource::collection($purchase->receptions()->with(self::RELATIONS)->get()->sortByDesc(fn (PurchaseReception $reception) => $reception->code)->values());
    }
}
