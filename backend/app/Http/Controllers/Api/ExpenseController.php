<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\ExpenseService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    private const RELATIONS = [
        'trip', 'purchase', 'category', 'currency', 'createdBy', 'approvedBy', 'rejectedBy', 'cancelledBy',
        'allocations.item.purchase', 'allocations.item.product.baseUnit', 'allocations.item.variant',
    ];

    private const MONEY = ['decimal:0,6', 'gt:0', 'lt:1000000000000'];

    public function __construct(private readonly ExpenseService $expenses)
    {
    }

    /** Liste, avec les totaux en dinars des depenses que designent les filtres. Seules les approuvees comptent. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $expenses = $this->filtered($request);
        $totals = (clone $expenses)->toBase()->selectRaw("
            count(*) filter (where status = 'approved') as count,
            coalesce(sum(amount_dzd) filter (where status = 'approved'), 0) as total,
            coalesce(sum(amount_dzd) filter (where status = 'submitted'), 0) as pending,
            coalesce(sum(amount_dzd) filter (where status = 'approved' and allocation_issue is not null), 0) as unallocated")->first();

        return ExpenseResource::collection(
            $expenses->with(['trip', 'purchase', 'category', 'currency'])
                ->tap(fn ($query) => $this->sort($query, $request->input('sort') ?? '-expense_date'))
                ->paginate($this->perPage($request))
        )->additional(['totals' => [
            'count' => $totals->count,
            'total_dzd' => $totals->total,
            'pending_dzd' => $totals->pending,
            'unallocated_dzd' => $totals->unallocated,
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $expense = $this->once($request, Expense::class, fn () => $this->save(null, $request));

        return $this->resource($expense)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource(Expense::findOrFail($expense));
    }

    public function update(Request $request, Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource($this->save(Expense::findOrFail($expense), $request));
    }

    /** Une depense approuvee ou annulee a compte dans les couts : elle s'annule et reste visible. */
    public function destroy(Workspace $workspace, string $expense): Response
    {
        $this->expenses->delete($expense);

        return response()->noContent();
    }

    /** Parts qu'une repartition donnerait, dans la devise de la depense. N'enregistre rien. */
    public function previewAllocation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'trip_id' => ['nullable', 'required_without:purchase_id', ...InWorkspace::owned('trips', true)],
            'purchase_id' => ['nullable', ...InWorkspace::owned('purchases', true)],
            'amount' => ['required', ...self::MONEY],
            ...$this->allocationRules('required'),
        ]);

        return response()->json(['data' => $this->expenses->preview($data)]);
    }

    public function allocate(Request $request, Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource($this->expenses->allocate($expense, $request->validate($this->allocationRules('required'))));
    }

    public function approve(Request $request, Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource($this->expenses->approve($expense, $request->user()));
    }

    public function reject(Request $request, Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource($this->expenses->reject($expense, $this->reason($request), $request->user()));
    }

    public function cancel(Request $request, Workspace $workspace, string $expense): ExpenseResource
    {
        return $this->resource($this->expenses->cancel($expense, $this->reason($request), $request->user()));
    }

    /** @return Builder<Expense> */
    private function filtered(Request $request): Builder
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(Expense::STATUSES)],
            'expense_category_id' => ['nullable', ...InWorkspace::shared('expense_categories')],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips')],
            'purchase_id' => ['nullable', ...InWorkspace::owned('purchases')],
            'unallocated' => ['nullable', 'boolean'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', 'in:code,-code,expense_date,-expense_date,amount_dzd,-amount_dzd'],
        ]);
        $equals = array_filter(array_intersect_key($filters, array_flip(['status', 'expense_category_id', 'trip_id', 'purchase_id'])));

        return Expense::query()->where($equals)
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, ['code', 'vendor', 'vendor_invoice_number', 'notes']))
            ->when($request->boolean('unallocated'), fn ($query) => $query->unallocated())
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('expense_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('expense_date', '<=', $date));
    }

    private function save(?Expense $expense, Request $request): Expense
    {
        $presence = $expense ? 'sometimes' : 'required';
        $data = $request->validate([
            'code' => ['sometimes', 'required', 'string', 'max:50', InWorkspace::unique('expenses', 'code', $expense?->id)],
            'expense_category_id' => [$presence, ...InWorkspace::shared('expense_categories')],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'purchase_id' => ['nullable', ...InWorkspace::owned('purchases', true)],
            'vendor' => ['nullable', 'string', 'max:191'],
            'vendor_invoice_number' => ['nullable', 'string', 'max:100'],
            'expense_date' => [$presence, 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'currency_id' => [$presence, ...InWorkspace::shared('currencies')],
            'amount' => [$presence, ...self::MONEY],
            'exchange_rate' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'is_estimated' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:5000'],
            ...$this->allocationRules('sometimes'),
        ]);
        $role = $request->user()->currentWorkspaceMembership->role;

        if (isset($data['allocation_type']) && !$role->hasPermissionTo('allocate_expenses')) {
            throw new ApiException(403, 'ACCESS_DENIED', 'This action requires the following permission: allocate_expenses');
        }

        return $this->expenses->save($expense?->id, $data, $request->user(), $role->hasPermissionTo('approve_expenses'));
    }

    /** @return array<string, mixed> */
    private function allocationRules(string $presence): array
    {
        return [
            'allocation_type' => [$presence, Rule::in(Expense::METHODS)],
            'parts' => ['nullable', 'array', 'list', 'max:1000', 'exclude_unless:allocation_type,manual'],
            'parts.*.purchase_item_id' => ['required', 'distinct', ...InWorkspace::owned('purchase_items')],
            'parts.*.amount' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
        ];
    }

    private function reason(Request $request): string
    {
        return $request->validate(['reason' => ['required', 'string', 'max:500']])['reason'];
    }

    private function resource(Expense $expense): ExpenseResource
    {
        return new ExpenseResource($expense->refresh()->load(self::RELATIONS));
    }
}
