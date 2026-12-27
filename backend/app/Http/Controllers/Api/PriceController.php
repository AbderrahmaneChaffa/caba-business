<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\Workspace;
use App\Services\PriceAdvisor;
use App\Services\PriceCalculator;
use App\Support\PriceSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Prix de vente : conseilles, decides, et ceux qu'il faut revoir. Ces ecrans montrent les couts de revient. */
class PriceController extends Controller
{
    private const MARGIN = ['decimal:0,2', 'gte:1', 'lte:95'];

    public function __construct(private readonly PriceAdvisor $advisor)
    {
    }

    /** Articles a vendre. Un etat se compare a la marge visee par l'entreprise. */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'state' => ['nullable', 'in:missing,loss,low,review']]);
        $target = PriceSettings::get()['target_margin'];
        $articles = $this->advisor->list();
        $state = "case when base_price is null then 'missing' when unit_cost_dzd is null then 'ok' when base_price < unit_cost_dzd then 'loss' when margin_percentage < ? then 'low' else 'ok' end";

        if ($text = $filters['search'] ?? null) {
            $pattern = '%' . addcslashes($text, '%_\\') . '%';
            $articles->where(fn ($query) => collect(['code', 'name', 'name_fr', 'name_ar', 'variant_name', 'variant_code'])->each(fn (string $column) => $query->orWhere($column, 'ilike', $pattern)));
        }
        $counts = (clone $articles)->selectRaw("{$state} as state, count(*) as count", [$target])->groupBy('state')->pluck('count', 'state');

        match ($filters['state'] ?? null) {
            null => null,
            'review' => $articles->whereRaw("{$state} <> 'ok'", [$target]),
            default => $articles->whereRaw("{$state} = ?", [$target, $filters['state']]),
        };
        // D'abord ce qui fait perdre de l'argent
        $page = $articles->select('articles.*')->selectRaw("{$state} as state", [$target])
            ->orderByRaw("array_position(array['loss', 'low', 'missing', 'ok'], {$state})", [$target])->orderBy('name')->orderBy('variant_name')->orderBy('product_id')->orderBy('variant_id')
            ->paginate($this->perPage($request));

        return response()->json([
            'data' => collect($page->items())->map(fn (object $row) => [
                'product' => ['id' => $row->product_id, 'code' => $row->code, 'name' => $row->name, 'name_fr' => $row->name_fr, 'name_ar' => $row->name_ar],
                'variant' => $row->variant_id ? ['id' => $row->variant_id, 'code' => $row->variant_code, 'name' => $row->variant_name] : null,
                'state' => $row->state,
                'unit_cost_dzd' => $row->unit_cost_dzd,
                'is_estimated' => (bool) $row->latest_is_estimated,
                'stock_quantity' => $row->stock_quantity ?? '0.000000',
                'prices' => json_decode($row->prices ?? '[]', true),
                'margin_percentage' => $row->margin_percentage,
            ]),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
            'counts' => ['missing' => $counts['missing'] ?? 0, 'loss' => $counts['loss'] ?? 0, 'low' => $counts['low'] ?? 0],
            'settings' => PriceSettings::get(),
        ]);
    }

    public function show(Request $request, Workspace $workspace, string $product): JsonResponse
    {
        $asked = $request->validate([
            'variant_id' => ['nullable', 'uuid'],
            'basis' => ['nullable', 'in:latest,average,custom'],
            'unit_cost' => ['nullable', 'required_if:basis,custom', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
            'margin' => ['nullable', ...self::MARGIN],
            'rounding' => ['nullable', Rule::in(array_keys(PriceCalculator::ROUNDINGS))],
        ]);

        return $this->advice($this->article($product, $asked['variant_id'] ?? null), $asked);
    }

    public function update(Request $request, Workspace $workspace, string $product): JsonResponse
    {
        $data = $request->validate([
            'variant_id' => ['nullable', 'uuid'],
            'unit_cost' => ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'margin' => ['nullable', ...self::MARGIN],
            'rounding' => ['nullable', Rule::in(array_keys(PriceCalculator::ROUNDINGS))],
            'prices' => ['required', 'array', 'min:1', 'max:20'],
            'prices.*.unit_id' => ['required', 'distinct', 'uuid'],
            'prices.*.price' => ['present', 'nullable', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
        ]);
        $product = $this->article($product, $data['variant_id'] ?? null);
        $this->advisor->decide($product, $data, $request->user());

        return $this->advice($product, array_intersect_key($data, ['variant_id' => 1, 'margin' => 1, 'rounding' => 1]));
    }

    public function updateSettings(Request $request, Workspace $workspace): JsonResponse
    {
        $data = $request->validate(['target_margin' => ['sometimes', ...self::MARGIN], 'rounding' => ['sometimes', Rule::in(array_keys(PriceCalculator::ROUNDINGS))]]);
        PriceSettings::put(array_map('strval', $data));

        return response()->json(['data' => PriceSettings::get()]);
    }

    private function article(string $id, ?string $variant): Product
    {
        $product = Product::with(['baseUnit', 'packagings.unit', 'variants', 'category', 'supplier'])->findOrFail($id);
        abort_if($variant && !$product->variants->contains('id', $variant), 404);

        return $product;
    }

    /** @param  array<string, mixed>  $asked */
    private function advice(Product $product, array $asked): JsonResponse
    {
        $history = ProductPrice::of($product->id, $asked['variant_id'] ?? null)->with(['unit', 'createdBy'])->orderByDesc('created_at')->orderBy('id')->limit(30)->get();

        return response()->json(['data' => [
            'product' => new ProductResource($product),
            'variant_id' => $asked['variant_id'] ?? null,
            ...$this->advisor->advise($product, $asked),
            'history' => $history->map(fn (ProductPrice $price) => [
                ...$price->only(['id', 'price', 'unit_cost_dzd', 'target_margin', 'created_at', 'ended_at']),
                'unit' => $price->unit->only(['id', 'symbol']), 'created_by' => $price->createdBy?->name,
            ]),
        ]]);
    }
}
