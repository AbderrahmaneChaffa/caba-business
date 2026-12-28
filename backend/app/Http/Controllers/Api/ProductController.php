<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExchangeRateResource;
use App\Http\Resources\ProductResource;
use App\Market\ListingService;
use App\Models\Currency;
use App\Models\InventoryBatch;
use App\Models\Product;
use App\Models\PurchaseItem;
use App\Models\Unit;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\CodeGenerator;
use App\Services\CostUpdater;
use App\Services\PlanLimits;
use App\Services\PurchasePriceCalculator;
use App\Services\StockLedger;
use App\Services\UnitConverter;
use App\Support\References;
use Brick\Math\BigDecimal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Unique;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    public function __construct(
        private readonly CodeGenerator $codes,
        private readonly PlanLimits $limits,
        private readonly UnitConverter $units,
        private readonly CostUpdater $costs,
        private readonly StockLedger $stock,
        private readonly ListingService $listings,
    ) {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', ...InWorkspace::owned('product_categories')],
            'supplier_id' => ['nullable', ...InWorkspace::owned('suppliers')],
            'is_active' => ['nullable', 'in:0,1'],
            'sort' => ['nullable', 'in:name,-name,code,-code,created_at,-created_at'],
        ]);

        $products = Product::with(['category', 'supplier', 'baseUnit', 'packagings.unit'])
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, [
                'name', 'name_fr', 'name_ar', 'code', 'barcode',
            ]))
            ->when($filters['category_id'] ?? null, fn ($query, $id) => $query->where('category_id', $id))
            ->when($filters['supplier_id'] ?? null, fn ($query, $id) => $query->where('supplier_id', $id))
            ->when(isset($filters['is_active']), fn ($query) => $query->where('is_active', $filters['is_active'] === '1'))
            ->tap(fn ($query) => $this->sort($query, $filters['sort'] ?? 'name'))
            ->paginate($this->perPage($request));

        return ProductResource::collection($products);
    }

    /** Produits actifs qui correspondent a une recherche, avec de quoi remplir une ligne d'achat ou de vente. */
    public function options(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            // Les plus recemment achetes ou ajoutes, gardes sur l'appareil pour saisir sans connexion
            'recent' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);
        $search = $filters['search'] ?? null;
        $recent = $filters['recent'] ?? null;
        $lastPurchases = fn () => PurchaseItem::query()->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')
            ->groupBy('purchase_items.product_id')->select('purchase_items.product_id')->selectRaw('max(purchases.order_date) as last_purchase');

        return ProductResource::collection(
            Product::with(['baseUnit', 'packagings.unit', 'variants' => fn ($query) => $query->where('is_active', true)])
                ->where('is_active', true)
                ->when($search, fn ($query) => $this->search($query, $search, ['name', 'name_fr', 'name_ar', 'code', 'barcode']))
                ->when($recent, fn ($query) => $query->select('products.*')
                    ->leftJoinSub($lastPurchases(), 'bought', 'bought.product_id', '=', 'products.id')
                    ->orderByRaw('greatest(bought.last_purchase, products.created_at::date) desc'))
                ->orderBy('name')->orderBy('products.id')->limit($recent ?? 20)->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeFields($request);
        $data = $request->validate($this->rules('required'));

        $product = DB::transaction(function () use ($data) {
            $this->limits->ensureRoomFor('max_products', Product::query());

            $data['code'] ??= $this->codes->next(Product::class, 'PRD');
            $data['base_unit_id'] ??= Unit::whereNull('workspace_id')->where('symbol', 'pcs')->value('id');

            return $this->save(new Product(), $data);
        });

        return $this->resource($product)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $product): ProductResource
    {
        return $this->resource(Product::findOrFail($product));
    }

    public function update(Request $request, Workspace $workspace, string $product): ProductResource
    {
        $this->authorizeFields($request);
        $product = Product::findOrFail($product);
        $data = $request->validate($this->rules('sometimes', $product));
        $data['code'] ??= $product->code;
        $data['base_unit_id'] ??= $product->base_unit_id;

        if ($data['base_unit_id'] !== $product->base_unit_id) {
            References::forbid($product, 'The base unit of a product already in use cannot be changed.');

            // « 40 » ne veut plus rien dire si l'unite de base passe de la piece au kilo
            if (!array_key_exists('packagings', $data) && $product->packagings()->exists()) {
                throw ValidationException::withMessages(['packagings' => __('validation.required', ['attribute' => __('validation.attributes.packagings')])]);
            }
        }

        // Un poids corrige touche aussi des couts : en cas d'interblocage avec une reception, tout est rejoue
        $product = DB::transaction(function () use ($product, $data) {
            $product = Product::findOrFail($product->id);
            $this->protectStock($product, $data);

            return $this->save($product, $data);
        }, 3);

        return $this->resource($product);
    }

    public function destroy(Workspace $workspace, string $product): Response
    {
        $product = Product::findOrFail($product);
        References::forbid($product, 'This product has been used. Deactivate it instead.');

        DB::transaction(function () use ($product) {
            $product->variants->each->delete(); // leurs codes redeviennent libres
            $product->delete();
            $product->images->each->delete();
        });

        return response()->noContent();
    }

    /** Prix d'achat au carton et a la piece, hors depenses de voyage. Rien n'est enregistre. */
    public function costPreview(Request $request, PurchasePriceCalculator $calculator, Workspace $workspace, string $product): JsonResponse
    {
        $product = Product::with(['baseUnit', 'packagings'])->findOrFail($product);
        $data = $request->validate([
            'quantity' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
            'unit_id' => ['required', ...InWorkspace::shared('units')],
            'total' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
            'currency_id' => ['required', ...InWorkspace::shared('currencies')],
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $preview = $calculator->preview(
            $product,
            (string) $data['quantity'],
            Unit::findOrFail($data['unit_id']),
            (string) $data['total'],
            Currency::findOrFail($data['currency_id']),
            $data['date'] ?? $this->today(),
        );
        $preview['rate'] = $preview['rate'] ? new ExchangeRateResource($preview['rate']) : null;

        return response()->json(['data' => $preview]);
    }

    /**
     * Avec du stock, changer la facon de le valoriser ou cesser de le suivre fausserait les couts deja comptes.
     *
     * @param  array<string, mixed>  $data
     */
    private function protectStock(Product $product, array $data): void
    {
        $this->stock->lock([$product->id]);
        $batches = InventoryBatch::owned()->where('product_id', $product->id);

        foreach (['costing_method', 'track_inventory'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] != $product->$field && (clone $batches)->exists()) {
                throw ValidationException::withMessages([$field => __('validation.stock_not_empty')]);
            }
        }
        if (array_key_exists('variants', $data) && (clone $batches)->whereNotNull('variant_id')->whereNotIn('variant_id', array_filter(array_column($data['variants'], 'id')))->exists()) {
            throw ValidationException::withMessages(['variants' => __('validation.variant_in_stock')]);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function save(Product $product, array $data): Product
    {
        $product->fill(Arr::except($data, ['packagings', 'variants']))->save();
        $product->unsetRelations();

        if (!$product->wasRecentlyCreated && $product->wasChanged(['weight', 'volume'])) {
            $this->costs->productMeasured($product);
        }

        if (array_key_exists('packagings', $data)) {
            $this->validatePackagings($product, $data['packagings']);
            $this->syncChildren($product->packagings(), $data['packagings'], 'packagings', 'unit_id');
        }

        if (array_key_exists('variants', $data)) {
            $this->syncChildren($product->variants(), $this->withVariantCodes($product, $data['variants']), 'variants');
        }

        // Une unite d'achat ou de vente dont on ignore le contenu rendrait tout calcul impossible
        foreach (['purchase_unit_id' => 'purchaseUnit', 'sale_unit_id' => 'saleUnit'] as $field => $relation) {
            if ($product->$relation && !$this->units->factor($product, $product->$relation)) {
                throw ValidationException::withMessages([$field => __('validation.packaging_required')]);
            }
        }
        if (!$product->wasRecentlyCreated) {
            $this->listings->productChanged($product);
        }

        return $product;
    }

    /**
     * @param  list<array{unit_id: string, quantity: mixed}>  $packagings
     */
    private function validatePackagings(Product $product, array $packagings): void
    {
        $units = Unit::findMany(array_column($packagings, 'unit_id'))->keyBy('id');
        $base = $product->baseUnit;

        foreach ($packagings as $index => $packaging) {
            $unit = $units[$packaging['unit_id']];

            // Une douzaine fait toujours 12 pieces : seul un contenu variable se definit sur le produit
            if ($unit->is($base) || ($unit->type === $base->type && $unit->base_factor !== null && $base->base_factor !== null)) {
                throw ValidationException::withMessages(["packagings.{$index}.unit_id" => __('validation.packaging_fixed')]);
            }

            if ($base->type === 'count' && BigDecimal::of((string) $packaging['quantity'])->strippedOfTrailingZeros()->getScale() > 0) {
                throw ValidationException::withMessages(["packagings.{$index}.quantity" => __('validation.integer', ['attribute' => __('validation.attributes.quantity')])]);
            }
        }
    }

    /**
     * Une variante sans code recoit celui du produit suivi du premier numero libre : PRD-0001-1, PRD-0001-2…
     *
     * @param  list<array<string, mixed>>  $variants
     * @return list<array<string, mixed>>
     */
    private function withVariantCodes(Product $product, array $variants): array
    {
        $existing = $product->variants()->withTrashed()->pluck('code', 'id');
        $taken = [...$existing->values(), ...array_filter(array_column($variants, 'code'))];
        $number = 0;

        foreach ($variants as &$variant) {
            if (empty($variant['code']) && !$variant['code'] = $existing->get($variant['id'] ?? '')) {
                do {
                    $variant['code'] = $product->code . '-' . ++$number;
                } while (in_array($variant['code'], $taken, true));
            }
        }

        return $variants;
    }

    /** Modifier un produit ne suffit pas pour ces champs. La methode de cout decide des marges a venir. */
    private function authorizeFields(Request $request): void
    {
        $role = $request->user()->currentWorkspaceMembership->role;

        foreach (['variants' => 'manage_product_variants', 'costing_method' => 'manage_landed_costs'] as $field => $permission) {
            if ($request->has($field) && !$role->hasPermissionTo($permission)) {
                throw new ApiException(403, 'ACCESS_DENIED', "This action requires the following permission: {$permission}");
            }
        }
    }

    private function resource(Product $product): ProductResource
    {
        return new ProductResource($product->refresh()->load(['category', 'supplier', 'baseUnit', 'packagings.unit', 'variants']));
    }

    private function rules(string $presence, ?Product $product = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:191'],
            'code' => ['nullable', 'string', 'max:50', InWorkspace::unique('products', 'code', $product?->id)],
            'barcode' => ['nullable', 'string', 'max:50', InWorkspace::unique('products', 'barcode', $product?->id)],
            'name_fr' => ['nullable', 'string', 'max:191'],
            'name_ar' => ['nullable', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:5000'],
            'origin_country' => ['nullable', 'string', 'regex:/^[A-Z]{2}$/'],
            'category_id' => ['nullable', ...InWorkspace::owned('product_categories')],
            'supplier_id' => ['nullable', ...InWorkspace::owned('suppliers', softDeletes: true)],
            'base_unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'purchase_unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'sale_unit_id' => ['nullable', ...InWorkspace::shared('units')],
            'weight' => ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'volume' => ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'costing_method' => ['sometimes', 'in:FIFO,WAC'],
            'min_stock_level' => ['sometimes', 'decimal:0,6', 'gte:0', 'lt:1000000000'],
            'is_active' => ['sometimes', 'boolean'],
            'is_sellable' => ['sometimes', 'boolean'],
            'is_purchasable' => ['sometimes', 'boolean'],
            'track_inventory' => ['sometimes', 'boolean'],
            'packagings' => ['sometimes', 'array', 'list', 'max:20'],
            'packagings.*.unit_id' => ['required', 'distinct', ...InWorkspace::shared('units')],
            'packagings.*.quantity' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
            'variants' => ['sometimes', 'array', 'list', 'max:100'],
            'variants.*.id' => ['sometimes', 'nullable', 'uuid'],
            'variants.*.name' => ['required', 'string', 'max:191'],
            'variants.*.code' => ['nullable', 'string', 'max:60', 'distinct:ignore_case', $this->uniqueVariant('code', $product)],
            'variants.*.barcode' => ['nullable', 'string', 'max:50', 'distinct', $this->uniqueVariant('barcode', $product)],
            'variants.*.is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** Unique parmi les variantes des autres produits ; entre elles, « distinct » suffit. */
    private function uniqueVariant(string $column, ?Product $product): Unique
    {
        $rule = InWorkspace::unique('product_variants', $column);

        return $product ? $rule->whereNot('product_id', $product->id) : $rule;
    }
}
