<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StockTransferResource;
use App\Models\InventoryTransfer;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class StockTransferController extends Controller
{
    private const RELATIONS = ['from', 'to', 'batches.product.baseUnit', 'batches.variant', 'createdBy', 'receivedBy', 'cancelledBy'];

    public function __construct(private readonly StockService $stock)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $status = $request->validate(['status' => ['nullable', 'in:in_transit,received,cancelled']])['status'] ?? null;

        return StockTransferResource::collection(
            InventoryTransfer::with(self::RELATIONS)->when($status, fn ($query) => $query->where('status', $status))
                ->orderByDesc('transfer_date')->orderByDesc('code')->paginate($this->perPage($request))
        );
    }

    public function show(Workspace $workspace, string $transfer): StockTransferResource
    {
        return $this->resource(InventoryTransfer::findOrFail($transfer));
    }

    public function store(Request $request): JsonResponse
    {
        $rules = [
            'from_warehouse_id' => ['required', ...InWorkspace::owned('warehouses', true)],
            'to_warehouse_id' => ['required', 'different:from_warehouse_id', ...InWorkspace::owned('warehouses', true)],
            'transfer_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'expected_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:transfer_date'],
            // Vrai : la marchandise est partie mais pas encore arrivee
            'in_transit' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', ...InWorkspace::owned('products', true)],
            'items.*.variant_id' => ['nullable', 'uuid'],
            'items.*.unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'items.*.quantity' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
        ];
        $transfer = $this->once($request, InventoryTransfer::class, fn () => $this->stock->transfer($request->validate($rules), $request->user()));

        return $this->resource($transfer)->response()->setStatusCode(201);
    }

    public function receive(Request $request, Workspace $workspace, string $transfer): StockTransferResource
    {
        $date = $request->validate(['received_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()]])['received_date'];

        return $this->resource($this->stock->receiveTransfer($transfer, $date, $request->user()));
    }

    public function cancel(Request $request, Workspace $workspace, string $transfer): StockTransferResource
    {
        return $this->resource($this->stock->cancelTransfer($transfer, $this->today(), $request->user()));
    }

    private function resource(InventoryTransfer $transfer): StockTransferResource
    {
        return new StockTransferResource($transfer->refresh()->load(self::RELATIONS));
    }
}
