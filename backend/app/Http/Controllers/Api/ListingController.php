<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Market\ListingPrice;
use App\Market\ListingService;
use App\Models\Listing;
use App\Models\ListingVariant;
use App\Models\MarketCategory;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Models\Unit;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

/** Annonces de la boutique de l'espace, vues par le commercant. */
class ListingController extends Controller
{
    private const STATUSES = ['draft', 'pending', 'published', 'paused', 'rejected', 'removed'];

    public function __construct(private readonly ListingService $listings)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'category_id' => ['nullable', 'uuid'],
            'sort' => ['nullable', 'in:title,-title,created_at,-created_at,sold_count,-sold_count,available,-available'],
        ]);
        $page = Listing::with(['product', 'category', 'variants', 'images'])
            ->when($data['search'] ?? null, fn ($query, $text) => $query->where(fn ($query) => $query
                ->where('title', 'ilike', $pattern = '%' . addcslashes($text, '%_\\') . '%')
                ->orWhereHas('product', fn ($product) => $product->where('name', 'ilike', $pattern)->orWhere('code', 'ilike', $pattern))))
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['category_id'] ?? null, fn ($query, $category) => $query->where('market_category_id', $category))
            ->tap(fn ($query) => $this->sort($query, $data['sort'] ?? '-created_at'))
            ->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->map($this->format(...)),
            'meta' => [
                ...Arr::only($page->toArray(), ['current_page', 'last_page', 'per_page', 'total']),
                'statuses' => (object) Listing::toBase()->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status')->all(),
            ],
        ]);
    }

    /** Produits vendus par l'entreprise qui n'ont pas encore d'annonce. */
    public function candidates(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:100']]);
        $products = Product::where('is_active', true)->where('is_sellable', true)
            ->whereNotExists(fn ($query) => $query->selectRaw('1')->from('listings')->whereColumn('listings.product_id', 'products.id'))
            ->when($data['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['name', 'name_fr', 'name_ar', 'code', 'barcode']))
            ->orderBy('name')->orderBy('id')->limit(30)->get();

        return response()->json(['data' => $products->map->only(['id', 'code', 'name'])]);
    }

    public function show(Workspace $workspace, string $listing): JsonResponse
    {
        return $this->one(Listing::findOrFail($listing));
    }

    /** Annonce d'un produit, s'il en a une, et tout ce qu'il faut pour la remplir. */
    public function ofProduct(Workspace $workspace, string $product): JsonResponse
    {
        $product = Product::findOrFail($product);
        $listing = Listing::where('product_id', $product->id)->first();

        return $listing ? $this->one($listing) : response()->json(['data' => null, 'product' => $this->product($product)]);
    }

    public function store(Request $request): JsonResponse
    {
        $product = $request->validate(['product_id' => ['required', ...InWorkspace::owned('products', softDeletes: true), Rule::unique('listings', 'product_id')]]);

        return $this->one($this->listings->save(null, [...$request->validate($this->rules()), ...$product]))->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $listing): JsonResponse
    {
        return $this->one($this->listings->save($listing, $request->validate($this->rules())));
    }

    public function updateStatus(Request $request, Workspace $workspace, string $listing): JsonResponse
    {
        $data = $request->validate(['action' => ['required', 'in:publish,pause']]);

        return $this->one($this->listings->change($listing, $data['action']));
    }

    public function destroy(Workspace $workspace, string $listing): Response
    {
        $this->listings->delete($listing);

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function rules(): array
    {
        $price = ['decimal:0,2', 'gt:0', 'lt:1000000000'];

        return [
            'title' => ['required', 'string', 'min:3', 'max:140'],
            'description' => ['nullable', 'string', 'max:5000'],
            'details' => ['sometimes', 'array', 'list', 'max:15'],
            'details.*.label' => ['required', 'string', 'max:60'],
            'details.*.value' => ['required', 'string', 'max:160'],
            'market_category_id' => ['nullable', 'uuid', Rule::exists('market_categories', 'id')->where('is_active', true)],
            'unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'price' => ['required', ...$price],
            'promo_price' => ['nullable', ...$price],
            'promo_from' => ['nullable', 'date_format:Y-m-d'],
            'promo_until' => ['nullable', 'date_format:Y-m-d', ...(request()->filled('promo_from') ? ['after_or_equal:promo_from'] : [])],
            // Envoyee seulement si le commercant la change : des ventes ont pu la reduire entre-temps
            'quantity_left' => ['sometimes', 'nullable', 'integer', 'between:0,1000000'],
            'variants' => ['sometimes', 'array', 'list', 'max:100'],
            'variants.*.variant_id' => ['required', 'uuid', 'distinct'],
            'variants.*.is_active' => ['required', 'boolean'],
            'variants.*.price' => ['nullable', ...$price],
            'variants.*.promo_price' => ['nullable', ...$price],
            'variants.*.quantity_left' => ['sometimes', 'nullable', 'integer', 'between:0,1000000'],
        ];
    }

    private function one(Listing $listing): JsonResponse
    {
        $listing->load(['product.baseUnit', 'product.packagings.unit', 'product.variants', 'category', 'variants', 'images', 'store']);

        return response()->json(['data' => [
            ...$this->format($listing),
            ...$listing->only(['description', 'details', 'unit_id', 'promo_from', 'promo_until']),
            'missing' => $this->listings->missing($listing),
            'store' => $listing->store->only(['slug', 'name', 'status', 'is_open']),
        ], 'product' => $this->product($listing->product)]);
    }

    /** @return array<string, mixed> */
    private function format(Listing $listing): array
    {
        return [
            ...$listing->only(['id', 'slug', 'title', 'status', 'status_reason', 'is_live', 'price', 'promo_price', 'unit_names', 'unit_quantity', 'quantity_left', 'available', 'sold_count', 'published_at', 'market_category_id']),
            'is_promoted' => ListingPrice::of($listing)['regular_price'] !== null,
            'category' => $listing->category?->card(),
            'image' => $listing->images->first()?->card(),
            'product' => $listing->product->only(['id', 'code', 'name']),
            'variants' => $listing->variants->map(fn (ListingVariant $variant) => $variant->only(['id', 'variant_id', 'name', 'is_active', 'price', 'promo_price', 'quantity_left', 'available'])),
        ];
    }

    /** @return array<string, mixed> */
    private function product(Product $product): array
    {
        $product->loadMissing(['baseUnit', 'packagings.unit', 'variants', 'images']);
        $unit = fn (Unit $unit) => [...$unit->only(['id', 'name', 'symbol', 'type']), 'is_shared' => $unit->isShared()];

        return [
            ...$product->only(['id', 'code', 'name', 'name_ar', 'description', 'is_active', 'is_sellable', 'track_inventory', 'sale_unit_id']),
            'base_unit' => $unit($product->baseUnit),
            'packagings' => $product->packagings->map(fn ($packaging) => ['unit' => $unit($packaging->unit), 'quantity' => $packaging->quantity]),
            'variants' => $product->variants->map(fn (ProductVariant $variant) => $variant->only(['id', 'name', 'is_active'])),
            'images' => $product->images->sortBy('sort_order')->values()->map(fn (ProductImage $image) => ['id' => $image->id, ...$image->card()]),
        ];
    }

    /** @return list<array<string, mixed>> */
    public static function categories(): array
    {
        return MarketCategory::where('is_active', true)->orderBy('position')->get()->map(fn (MarketCategory $category) => ['id' => $category->id, ...$category->card()])->all();
    }
}
