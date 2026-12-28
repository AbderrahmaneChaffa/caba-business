<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\PurchaseItemResource;
use App\Http\Resources\PurchaseResource;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\PurchaseService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class PurchaseController extends Controller
{
    private const RELATIONS = [
        'trip', 'supplier', 'currency', 'createdBy', 'cancelledBy',
        'items.product.baseUnit', 'items.product.packagings.unit', 'items.product.variants', 'items.variant', 'items.unit',
        'payments.method', 'payments.currency', 'payments.createdBy', 'payments.cancelledBy',
    ];

    /** Modifiables meme apres la reception : ils ne changent aucun montant. */
    private const ALWAYS_EDITABLE = ['supplier_invoice_number', 'notes'];

    public function __construct(private readonly PurchaseService $purchases)
    {
    }

    /** Liste, avec les totaux en dinars des achats engages parmi ceux que designent les filtres. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $purchases = $this->filtered($request);
        $totals = (clone $purchases)->committed()->toBase()
            ->selectRaw('count(*) as count, coalesce(sum(total_amount_dzd), 0) as total, coalesce(sum(balance_due_dzd), 0) as balance')->first();

        return PurchaseResource::collection(
            $purchases->with(['trip', 'supplier', 'currency'])
                ->tap(fn ($query) => $this->sort($query, $request->input('sort') ?? '-order_date'))
                ->paginate($this->perPage($request))
        )->additional(['totals' => [
            'count' => $totals->count,
            'total_amount_dzd' => $totals->total,
            'balance_due_dzd' => $totals->balance,
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $purchase = $this->once($request, Purchase::class, fn () => $this->save(null, $this->validated($request), $request));

        return $this->resource($purchase)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $purchase): PurchaseResource
    {
        return $this->resource(Purchase::findOrFail($purchase));
    }

    public function update(Request $request, Workspace $workspace, string $purchase): PurchaseResource
    {
        $purchase = Purchase::findOrFail($purchase);
        $data = $this->validated($request, $purchase);

        if (!$purchase->isEditable() && !array_diff(array_keys($data), self::ALWAYS_EDITABLE)) {
            $purchase->update($data);

            return $this->resource($purchase);
        }

        return $this->resource($this->save($purchase->id, $data, $request));
    }

    /** La reception demande sa propre permission ; les autres changements, celle de modifier un achat. */
    public function updateStatus(Request $request, Workspace $workspace, string $purchase): PurchaseResource
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(array_keys(Purchase::TRANSITIONS))],
            'received_date' => ['required_if:status,received', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'reason' => ['required_if:status,cancelled', 'string', 'max:500'],
        ]);
        $permission = $data['status'] === 'received' ? 'receive_purchases' : 'edit_purchases';

        if (!$request->user()->currentWorkspaceMembership->role->hasPermissionTo($permission)) {
            throw new ApiException(403, 'ACCESS_DENIED', "This action requires the following permission: {$permission}");
        }

        return $this->resource($this->purchases->changeStatus($purchase, $data, $request->user()));
    }

    /** Seul un brouillon se supprime. Un achat commande s'annule et reste visible. */
    public function destroy(Workspace $workspace, string $purchase): Response
    {
        $purchase = Purchase::findOrFail($purchase);

        if ($purchase->status !== 'draft' || $purchase->payments()->exists() || $purchase->expenses()->exists()) {
            throw new ApiException(409, 'IN_USE', 'Only a draft can be deleted. Cancel this purchase instead.');
        }
        $purchase->delete();

        return response()->noContent();
    }

    public function pay(Request $request, Workspace $workspace, string $purchase): JsonResponse
    {
        $rules = [
            'payment_method_id' => ['required', ...InWorkspace::shared('payment_methods')],
            'currency_id' => ['required', ...InWorkspace::shared('currencies')],
            'amount' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'settled_amount' => ['nullable', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'exchange_rate' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'payment_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'reference' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
        $purchase = $this->once($request, Purchase::class, fn () => $this->purchases->pay($purchase, $request->validate($rules), $request->user()));

        return $this->resource($purchase)->response()->setStatusCode(201);
    }

    public function cancelPayment(Request $request, Workspace $workspace, string $purchase, string $payment): PurchaseResource
    {
        $reason = $request->validate(['reason' => ['required', 'string', 'max:500']])['reason'];

        return $this->resource($this->purchases->cancelPayment($purchase, $payment, $reason, $request->user()));
    }

    /** Historique des prix d'achat d'un produit, tous fournisseurs confondus, du plus recent au plus ancien. */
    public function priceHistory(Request $request, Workspace $workspace, string $product): AnonymousResourceCollection
    {
        $items = PurchaseItem::with(['purchase.supplier', 'purchase.currency', 'variant', 'unit'])
            ->join('purchases', 'purchases.id', '=', 'purchase_items.purchase_id')->select('purchase_items.*')
            ->where('product_id', Product::findOrFail($product)->id)
            ->whereNull('purchases.deleted_at')->whereIn('purchases.status', Purchase::COMMITTED)
            ->orderByDesc('purchases.order_date')->orderByDesc('purchases.code')->orderBy('purchase_items.sort_order')
            ->paginate($this->perPage($request));

        return PurchaseItemResource::collection($items)->additional(['purchases' => $items->pluck('purchase')->unique('id')->mapWithKeys(
            fn (Purchase $purchase) => [$purchase->id => [
                ...$purchase->only(['id', 'code', 'exchange_rate']),
                'order_date' => $purchase->order_date->toDateString(),
                'supplier' => $purchase->supplier->only(['id', 'name']),
                'currency' => $purchase->currency->code,
            ]]
        )]);
    }

    /** @return Builder<Purchase> */
    private function filtered(Request $request): Builder
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in([...array_keys(Purchase::TRANSITIONS), 'late'])],
            'payment_status' => ['nullable', 'in:unpaid,partial,paid'],
            'supplier_id' => ['nullable', ...InWorkspace::owned('suppliers')],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips')],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', 'in:code,-code,order_date,-order_date,total_amount_dzd,-total_amount_dzd'],
        ]);

        return Purchase::query()
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where(function (Builder $query) use ($search) {
                $this->search($query, $search, ['code', 'supplier_invoice_number']);
                $query->orWhereHas('supplier', fn ($supplier) => $this->search($supplier, $search, ['name', 'trade_name']));
            }))
            ->when($filters['status'] ?? null, fn ($query, $status) => $status === 'late' ? $query->late($this->today()) : $query->where('status', $status))
            ->when($filters['payment_status'] ?? null, fn ($query, $status) => match ($status) {
                'paid' => $query->where('balance_due', 0),
                'unpaid' => $query->where('balance_due', '>', 0)->where('paid_amount', 0),
                'partial' => $query->where('balance_due', '>', 0)->where('paid_amount', '>', 0),
            })
            ->when($filters['supplier_id'] ?? null, fn ($query, $id) => $query->where('supplier_id', $id))
            ->when($filters['trip_id'] ?? null, fn ($query, $id) => $query->where('trip_id', $id))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('order_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('order_date', '<=', $date));
    }

    /** @param  array<string, mixed>  $data */
    private function save(?string $id, array $data, Request $request): Purchase
    {
        return $this->purchases->save($id, $data, $request->user(), fn (Purchase $purchase, array $items) => $this->syncChildren($purchase->items(), $items, 'items'));
    }

    private function resource(Purchase $purchase): PurchaseResource
    {
        return new PurchaseResource($purchase->refresh()->load(self::RELATIONS));
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Purchase $purchase = null): array
    {
        $presence = $purchase ? 'sometimes' : 'required';
        $money = ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000000'];

        return $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:50', InWorkspace::unique('purchases', 'code', $purchase?->id)],
            'supplier_id' => [$presence, ...InWorkspace::owned('suppliers', true)],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'supplier_invoice_number' => ['nullable', 'string', 'max:100'],
            // Une creation est un brouillon ou une commande ; ensuite, updateStatus
            'status' => [$purchase ? 'prohibited' : 'sometimes', 'in:draft,ordered'],
            'order_date' => [$presence, 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'expected_date' => ['nullable', 'date_format:Y-m-d'],
            'currency_id' => [$presence, ...InWorkspace::shared('currencies')],
            'exchange_rate' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'discount_amount' => $money,
            'tax_amount' => $money,
            'shipping_cost' => $money,
            'other_charges' => $money,
            'notes' => ['nullable', 'string', 'max:5000'],
            'items' => [$presence, 'array', 'list', 'min:1', 'max:200'],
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
        ]);
    }
}
