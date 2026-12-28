<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StockAdjustmentResource;
use App\Models\InventoryAdjustment;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class StockAdjustmentController extends Controller
{
    private const RELATIONS = ['warehouse', 'product.baseUnit', 'variant', 'createdBy'];

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate(['product_id' => ['nullable', ...InWorkspace::owned('products')]]);

        return StockAdjustmentResource::collection(
            InventoryAdjustment::with(self::RELATIONS)
                ->when($filters['product_id'] ?? null, fn ($query, $id) => $query->where('product_id', $id))
                ->orderByDesc('created_at')->orderByDesc('code')->paginate($this->perPage($request))
        );
    }

    public function show(Workspace $workspace, string $adjustment): StockAdjustmentResource
    {
        return new StockAdjustmentResource(InventoryAdjustment::with(self::RELATIONS)->findOrFail($adjustment));
    }

    public function store(Request $request, StockService $stock): JsonResponse
    {
        $type = $request->input('type');
        $rules = [
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', true)],
            'product_id' => ['required', ...InWorkspace::owned('products', true)],
            'variant_id' => ['nullable', 'uuid'],
            'unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'type' => ['required', Rule::in(array_keys(InventoryAdjustment::REASONS))],
            'reason' => ['required', Rule::in(InventoryAdjustment::REASONS[is_string($type) ? $type : ''] ?? [])],
            'quantity' => ['required_unless:type,correction', 'prohibited_if:type,correction', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
            'counted_quantity' => ['required_if:type,correction', 'prohibited_unless:type,correction', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'unit_cost' => ['nullable', 'prohibited_if:type,decrease', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'adjustment_date' => ['sometimes', 'required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
        $adjustment = $this->once($request, InventoryAdjustment::class, fn () => $stock->adjust(['adjustment_date' => $this->today(), ...$request->validate($rules)], $request->user()));

        return (new StockAdjustmentResource($adjustment->refresh()->load(self::RELATIONS)))->response()->setStatusCode(201);
    }
}
