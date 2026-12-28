<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SaleItemResource;
use App\Http\Resources\SaleResource;
use App\Models\Currency;
use App\Models\InventoryBatch;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Warehouse;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\PriceAdvisor;
use App\Services\SaleService;
use App\Services\StockLedger;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SaleController extends Controller
{
    /** Modifiables apres la confirmation : ils ne changent ni le stock, ni aucun montant. */
    private const ALWAYS_EDITABLE = ['customer_id', 'due_date', 'notes'];

    public function __construct(private readonly SaleService $sales)
    {
    }

    /** Liste, avec les totaux des ventes confirmees parmi celles que designent les filtres. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $sales = $this->filtered($request);
        $totals = (clone $sales)->committed()->toBase()->selectRaw(<<<'SQL'
            count(*) as count, coalesce(sum(total_amount - returned_amount), 0) as total, coalesce(sum(greatest(balance_due, 0)), 0) as balance,
            coalesce(sum(gross_profit), 0) as profit
            SQL)->first();

        return SaleResource::collection(
            $sales->with('customer')->withCount('items')
                ->tap(fn ($query) => $this->sort($query, $request->input('sort') ?? '-sale_date'))
                ->paginate($this->perPage($request))
        )->additional(['totals' => [
            'count' => $totals->count,
            'total_amount' => $totals->total,
            'balance_due' => $totals->balance,
            ...($request->user()->seesCosts() ? ['gross_profit' => $totals->profit] : []),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $sale = $this->once($request, Sale::class, function () use ($request) {
            $data = $this->validated($request);
            $data['sale_date'] ??= $this->today();
            $data['currency_id'] = Currency::where('code', 'DZD')->value('id');

            return $this->save(null, $data, $request);
        });

        return $this->resource($sale)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $sale): SaleResource
    {
        return $this->resource(Sale::findOrFail($sale));
    }

    public function update(Request $request, Workspace $workspace, string $sale): SaleResource
    {
        $sale = Sale::findOrFail($sale);
        $data = $this->validated($request, $sale);

        if (!$sale->isEditable() && !array_diff(array_keys($data), self::ALWAYS_EDITABLE)) {
            if (array_key_exists('customer_id', $data) && !$data['customer_id'] && !BigDecimal::of($sale->balance_due)->isZero()) {
                throw ValidationException::withMessages(['customer_id' => __('validation.credit_needs_customer')]);
            }
            $sale->fill($data);

            // Imprimes sur la facture
            if ($sale->isDirty(['customer_id', 'due_date'])) {
                $sale->ensureNotInvoiced();
            }
            $sale->save();

            return $this->resource($sale);
        }

        return $this->resource($this->save($sale->id, $data, $request));
    }

    /** Confirmer releve de la vente elle-meme ; revenir en arriere, du droit de la modifier. */
    public function updateStatus(Request $request, Workspace $workspace, string $sale): SaleResource
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(Sale::TRANSITIONS))],
            'reason' => ['required_if:status,cancelled', 'string', 'max:500'],
            ...$this->paymentRules('payment.', $request->input('status') === 'confirmed'),
        ]);

        if ($data['status'] !== 'confirmed') {
            $this->requirePermission($request, 'edit_sales');
        }

        return $this->resource($this->sales->changeStatus($sale, $data, $request->user()));
    }

    /** Seul un brouillon se supprime. Une vente confirmee s'annule et reste visible. */
    public function destroy(Workspace $workspace, string $sale): Response
    {
        $sale = Sale::findOrFail($sale);

        if ($sale->status !== 'draft' || $sale->payments()->exists() || $sale->returns()->exists()) {
            throw new ApiException(409, 'IN_USE', 'Only a draft can be deleted. Cancel this sale instead.');
        }
        $sale->delete();

        return response()->noContent();
    }

    /** Argent recu, ou rendu au client apres un retour. */
    public function pay(Request $request, Workspace $workspace, string $sale): JsonResponse
    {
        $sale = $this->once($request, Sale::class, function () use ($request, $sale) {
            $data = $request->validate(['type' => ['sometimes', 'in:payment,refund'], ...$this->paymentRules()]);
            $data['payment_date'] ??= $this->today();

            return $this->sales->pay($sale, $data, $request->user());
        });

        return $this->resource($sale)->response()->setStatusCode(201);
    }

    public function cancelPayment(Request $request, Workspace $workspace, string $sale, string $payment): SaleResource
    {
        $reason = $request->validate(['reason' => ['required', 'string', 'max:500']])['reason'];

        return $this->resource($this->sales->cancelPayment($sale, $payment, $reason, $request->user()));
    }

    /** Dernieres ventes d'un produit, de la plus recente a la plus ancienne. */
    public function ofProduct(Request $request, Workspace $workspace, string $product): AnonymousResourceCollection
    {
        $items = $this->soldLines(Product::findOrFail($product)->id)->with(['variant', 'unit', 'product.baseUnit'])->paginate($this->perPage($request));

        return SaleItemResource::collection($items);
    }

    /**
     * De quoi fixer un prix pendant la saisie : ce qu'il reste, les derniers prix pratiques et, pour les roles
     * qui voient les couts, ce que coutent les pieces qui sortiraient.
     */
    public function hint(Request $request, PriceAdvisor $prices, StockLedger $ledger): JsonResponse
    {
        $data = $request->validate([
            'product_id' => ['required', ...InWorkspace::owned('products', true)],
            'variant_id' => ['nullable', 'uuid'],
            'customer_id' => ['nullable', ...InWorkspace::owned('customers', true)],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', true)],
        ]);
        $product = Product::findOrFail($data['product_id']);
        $variant = $data['variant_id'] ?? null;
        $warehouse = $data['warehouse_id'] ?? Warehouse::where('is_default', true)->value('id');
        $batches = InventoryBatch::of($product->id, $variant)->where('status', 'active')->where('quantity_remaining', '>', 0)->where('warehouse_id', $warehouse);
        $lines = fn () => $this->soldLines($product->id)->where('sale_items.variant_id', $variant)->with(['unit', 'product.baseUnit']);
        $last = $lines()->first();
        $toCustomer = isset($data['customer_id']) ? $lines()->where('sales.customer_id', $data['customer_id'])->first() : null;

        return response()->json(['data' => [
            'track_inventory' => $product->track_inventory,
            'on_hand' => (string) BigDecimal::of((clone $batches)->sum('quantity_remaining')),
            // Promis a des commandes de Caba Market : une vente ne peut pas le prendre
            'reserved' => $warehouse ? (string) $ledger->reserved($product->id, $variant, $warehouse) : '0',
            // Prix decides par l'entreprise, par unite
            'prices' => $prices->current($product->id, $variant),
            'last_sale' => $last ? new SaleItemResource($last) : null,
            'last_sale_to_customer' => $toCustomer ? new SaleItemResource($toCustomer) : null,
            ...($request->user()->seesCosts() ? [
                // Dans l'ordre ou ils sortiraient
                'lots' => $batches->orderBy('received_date')->orderBy('sequence')->limit(100)->get()->map(fn (InventoryBatch $batch) => [
                    'quantity' => $batch->quantity_remaining, 'unit_cost_dzd' => $batch->unit_cost,
                ]),
            ] : []),
        ]]);
    }

    /** @return Builder<SaleItem> */
    private function soldLines(string $product): Builder
    {
        return SaleItem::with('sale.customer')
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')->select('sale_items.*')
            ->where('sale_items.product_id', $product)->whereNull('sales.deleted_at')->whereIn('sales.status', Sale::COMMITTED)
            ->orderByDesc('sales.sale_date')->orderByDesc('sales.approved_at')->orderBy('sale_items.sort_order');
    }

    /** @return Builder<Sale> */
    private function filtered(Request $request): Builder
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(array_keys(Sale::TRANSITIONS))],
            'payment_status' => ['nullable', 'in:unpaid,partial,paid,owing,overdue,refund_due'],
            'customer_id' => ['nullable', ...InWorkspace::owned('customers')],
            'source' => ['nullable', 'in:internal,market'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', 'in:code,-code,sale_date,-sale_date,total_amount,-total_amount,balance_due,-balance_due'],
        ]);

        return Sale::query()
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where(function (Builder $query) use ($search) {
                $this->search($query, $search, ['code']);
                $query->orWhereHas('customer', fn ($customer) => $this->search($customer, $search, ['name', 'phone', 'code']));
            }))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            // Un brouillon n'est ni paye, ni en retard
            ->when($filters['payment_status'] ?? null, fn ($query, $status) => match ($status) {
                'paid' => $query->committed()->where('balance_due', 0),
                'unpaid' => $query->committed()->where('balance_due', '>', 0)->where('paid_amount', 0),
                'partial' => $query->committed()->where('balance_due', '>', 0)->where('paid_amount', '>', 0),
                'owing' => $query->committed()->where('balance_due', '>', 0),
                'overdue' => $query->committed()->where('balance_due', '>', 0)->where('due_date', '<', $this->today()),
                'refund_due' => $query->committed()->where('balance_due', '<', 0),
            })
            ->when($filters['customer_id'] ?? null, fn ($query, $id) => $query->where('customer_id', $id))
            ->when($filters['source'] ?? null, fn ($query, $source) => $query->where('source', $source))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('sale_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('sale_date', '<=', $date));
    }

    /** @param  array<string, mixed>  $data */
    private function save(?string $id, array $data, Request $request): Sale
    {
        return $this->sales->save($id, $data, $request->user(), fn (Sale $sale, array $items) => $this->syncChildren($sale->items(), $items, 'items'));
    }

    private function resource(Sale $sale): SaleResource
    {
        return SaleResource::detailed($sale);
    }

    private function requirePermission(Request $request, string $permission): void
    {
        if (!$request->user()->currentWorkspaceMembership->role->hasPermissionTo($permission)) {
            throw new ApiException(403, 'ACCESS_DENIED', "This action requires the following permission: {$permission}");
        }
    }

    /** @return array<string, mixed> */
    private function paymentRules(string $prefix = '', bool $isAllowed = true): array
    {
        // « payment » accompagne une vente ; seul, le paiement est obligatoire
        $required = $prefix ? 'required_with:' . rtrim($prefix, '.') : 'required';

        return [
            ...($prefix ? [rtrim($prefix, '.') => [$isAllowed ? 'nullable' : 'prohibited', 'array']] : []),
            "{$prefix}payment_method_id" => [$required, ...InWorkspace::shared('payment_methods')],
            "{$prefix}amount" => [$required, 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            "{$prefix}payment_date" => ['nullable', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            "{$prefix}reference" => ['nullable', 'string', 'max:150'],
            "{$prefix}notes" => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Sale $sale = null): array
    {
        $money = ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000000'];

        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:50', InWorkspace::unique('sales', 'code', $sale?->id)],
            'customer_id' => ['nullable', ...InWorkspace::owned('customers', true)],
            'warehouse_id' => ['nullable', ...InWorkspace::owned('warehouses', true)],
            // Une vente confirmee change ensuite d'etat par « updateStatus »
            'status' => ['sometimes', 'in:draft,confirmed'],
            'sale_date' => ['sometimes', 'required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'discount_amount' => $money,
            'tax_amount' => $money,
            'shipping_cost' => $money,
            'notes' => ['nullable', 'string', 'max:5000'],
            'items' => ['sometimes', 'array', 'list', 'max:200'],
            'items.*.id' => ['sometimes', 'nullable', 'uuid'],
            'items.*.product_id' => ['required', ...InWorkspace::owned('products', true)],
            'items.*.variant_id' => ['nullable', 'uuid'],
            'items.*.unit_id' => ['required', ...InWorkspace::shared('units')],
            'items.*.quantity' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000'],
            'items.*.unit_price' => ['required', ...array_slice($money, 1)],
            'items.*.price_basis' => ['sometimes', 'in:unit,base,total'],
            'items.*.discount_percentage' => ['nullable', 'decimal:0,6', 'gte:0', 'lte:100'],
            'items.*.discount_amount' => [...$money, 'prohibits:items.*.discount_percentage'],
            'items.*.notes' => ['nullable', 'string', 'max:500'],
            ...$this->paymentRules('payment.', $request->input('status') === 'confirmed'),
        ]);
        $soldOn = $data['sale_date'] ?? $sale?->sale_date->toDateString() ?? $this->today();

        if (($data['due_date'] ?? null) && $data['due_date'] < $soldOn) {
            throw ValidationException::withMessages(['due_date' => __('validation.due_before_sale')]);
        }

        return $data;
    }
}
