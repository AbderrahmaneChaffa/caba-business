<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InventoryBatchResource;
use App\Http\Resources\ProductResource;
use App\Http\Resources\StockLevelResource;
use App\Http\Resources\StockMovementResource;
use App\Models\InventoryAdjustment;
use App\Models\InventoryBatch;
use App\Models\InventoryTransfer;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\StockMovement;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\StockReport;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Consultation du stock. Les couts ne partent que vers les roles qui voient les couts de revient. */
class InventoryController extends Controller
{
    public function __construct(private readonly StockReport $report)
    {
    }

    public function stock(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', ...InWorkspace::owned('product_categories')],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses')],
            'state' => ['nullable', 'in:in_stock,low,out'],
            'sort' => ['nullable', 'in:name,-name,on_hand,-on_hand,stock_value,-stock_value'],
        ]);
        $seesCosts = $request->user()->seesCosts();

        $levels = $this->report->levels($filters['warehouse_id'] ?? null)
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, ['products.name', 'products.name_fr', 'products.name_ar', 'products.code', 'products.barcode']))
            ->when($filters['category_id'] ?? null, fn ($query, $id) => $query->where('products.category_id', $id));
        $this->report->inState($levels, $filters['state'] ?? null);
        $totals = DB::query()->fromSub($levels, 'levels')
            ->selectRaw('count(*) filter (where on_hand > 0) as in_stock, coalesce(sum(stock_value), 0)::numeric(24, 6) as value')->first();
        $sort = $filters['sort'] ?? 'name';

        if (!$seesCosts) {
            $sort = str_replace('stock_value', 'on_hand', $sort); // l'ordre dirait lequel vaut le plus
        }
        $direction = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $column = ltrim($sort, '-');

        return StockLevelResource::collection(
            $levels->with(['category', 'baseUnit', 'packagings.unit'])
                ->orderBy($column === 'name' ? 'products.name' : $column, $direction)->orderBy('products.id')->paginate($this->perPage($request))
        )->additional(['totals' => [
            'in_stock' => $totals->in_stock,
            'low' => $this->report->lowCount(),
            ...($seesCosts ? ['value_dzd' => $totals->value] : []),
        ]]);
    }

    /** Un produit : ce qu'il en reste, ou, et de quels lots. */
    public function show(Request $request, Workspace $workspace, string $product): JsonResponse
    {
        $product = $this->report->levels()->with(['category', 'baseUnit', 'packagings.unit', 'variants'])->findOr($product, fn () => abort(404));
        $places = InventoryBatch::owned()->where('product_id', $product->id)->with(['warehouse', 'variant'])
            ->groupBy('warehouse_id', 'variant_id')->select('warehouse_id', 'variant_id')
            ->selectRaw("coalesce(sum(quantity_remaining) filter (where status = 'active'), 0) as on_hand")
            ->selectRaw("coalesce(sum(quantity_remaining) filter (where status = 'in_transit'), 0) as in_transit")->get();

        return response()->json(['data' => [
            ...(new StockLevelResource($product))->resolve($request),
            'product' => new ProductResource($product),
            'places' => $places->sortBy(fn ($place) => [!$place->warehouse->is_default, $place->warehouse->name, $place->variant?->name])->values()->map(fn ($place) => [
                'warehouse' => $place->warehouse->only(['id', 'code', 'name']),
                'variant' => $place->variant?->only(['id', 'code', 'name']),
                'on_hand' => $place->on_hand,
                'in_transit' => $place->in_transit,
            ]),
        ]]);
    }

    public function batches(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'product_id' => ['nullable', ...InWorkspace::owned('products')],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses')],
            'open' => ['nullable', 'in:0,1'],
        ]);

        return InventoryBatchResource::collection(
            InventoryBatch::with(['warehouse', 'variant', 'product.baseUnit', 'purchaseItem.purchase.supplier', 'originPurchaseItem.purchase.supplier', 'adjustment'])
                ->when($filters['product_id'] ?? null, fn ($query, $id) => $query->where('product_id', $id))
                ->when($filters['warehouse_id'] ?? null, fn ($query, $id) => $query->where('warehouse_id', $id))
                ->when(($filters['open'] ?? '1') === '1', fn ($query) => $query->owned())
                // Dans l'ordre ou ils sortiront
                ->orderBy('received_date')->orderBy('sequence')->paginate($this->perPage($request))
        );
    }

    public function movements(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'product_id' => ['nullable', ...InWorkspace::owned('products')],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses')],
            'type' => ['nullable', Rule::in(StockMovement::TYPES)],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $movements = StockMovement::with(['warehouse', 'product.baseUnit', 'variant', 'createdBy'])
            ->when($filters['product_id'] ?? null, fn ($query, $id) => $query->where('product_id', $id))
            ->when($filters['warehouse_id'] ?? null, fn ($query, $id) => $query->where('warehouse_id', $id))
            ->when($filters['type'] ?? null, fn ($query, $type) => $query->where('type', $type))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('moved_on', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('moved_on', '<=', $date))
            ->when(!$request->user()->seesCosts(), fn (Builder $query) => $query->where('type', '<>', 'revaluation'))
            ->orderByDesc('sequence')->paginate($this->perPage($request));

        $sources = ['purchase' => Purchase::class, 'adjustment' => InventoryAdjustment::class, 'transfer' => InventoryTransfer::class, 'sale' => Sale::class, 'return' => SaleReturn::class];
        foreach ($sources as $type => $model) {
            $mine = $movements->where('source_type', $type);
            $records = $model::findMany($mine->pluck('source_id')->unique())->keyBy('id');
            $mine->each(fn (StockMovement $movement) => $movement->setAttribute('source', $records->get($movement->source_id)));
        }

        return StockMovementResource::collection($movements);
    }

    /** Produits a racheter, les plus bas d'abord. */
    public function lowStock(Request $request): AnonymousResourceCollection
    {
        $levels = $this->report->levels()->with(['category', 'baseUnit', 'packagings.unit']);
        $this->report->inState($levels, 'low');

        return StockLevelResource::collection(
            $levels->orderByRaw('coalesce(levels.total_on_hand, 0) / products.min_stock_level')->orderBy('products.name')->orderBy('products.id')->paginate($this->perPage($request))
        );
    }

    public function valuation(): JsonResponse
    {
        return response()->json(['data' => $this->report->valuation()]);
    }
}
