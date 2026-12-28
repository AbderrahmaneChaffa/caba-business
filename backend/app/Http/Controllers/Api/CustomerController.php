<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CustomerResource;
use App\Models\Customer;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\CodeGenerator;
use App\Services\Receivables;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function __construct(private readonly CodeGenerator $codes)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'is_active' => ['nullable', 'in:0,1'],
            'owing' => ['nullable', 'in:0,1'],
            'sort' => ['nullable', 'in:name,-name,balance,-balance,last_sale_date,-last_sale_date'],
        ]);
        $customers = Customer::withBalance()
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, ['name', 'code', 'phone', 'email', 'city']))
            ->when(isset($filters['is_active']), fn ($query) => $query->where('is_active', $filters['is_active'] === '1'));
        // Le solde se calcule : il se filtre et se trie par-dessus
        $listed = Customer::fromSub($customers, 'customers')->when(($filters['owing'] ?? '0') === '1', fn ($query) => $query->where('balance', '>', 0));
        $owed = (clone $listed)->where('balance', '>', 0)->toBase()->selectRaw('count(*) as count, coalesce(sum(balance), 0) as total')->first();

        return CustomerResource::collection(
            $listed->tap(fn ($query) => $this->sort($query, $filters['sort'] ?? 'name'))->paginate($this->perPage($request))
        )->additional(['totals' => ['owing' => $owed->count, 'balance' => $owed->total]]);
    }

    /** Ce que doit chaque client, selon l'anciennete de ses ventes impayees. */
    public function receivables(Request $request, Receivables $receivables): JsonResponse
    {
        $page = $receivables->perCustomer($this->today())->paginate($this->perPage($request));

        return response()->json([
            'data' => $page->getCollection()->map(fn ($row) => [
                'customer' => ['id' => $row->customer_id, 'code' => $row->code, 'name' => $row->name, 'phone' => $row->phone, 'email' => $row->email],
                ...Receivables::amounts($row), 'sales_count' => $row->sales_count, 'oldest_on' => $row->oldest_on,
            ]),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
            'totals' => Receivables::amounts($receivables->totals($this->today())),
        ]);
    }

    /** Tous les clients, sans pagination : liste deroulante d'une vente, avec de quoi prevenir d'un credit depasse. */
    public function options(): JsonResponse
    {
        return response()->json(['data' => Customer::withBalance()->orderBy('name')->get()
            ->map->only(['id', 'code', 'name', 'phone', 'is_active', 'credit_limit', 'balance'])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules('required'));

        $customer = DB::transaction(function () use ($data) {
            $data['code'] ??= $this->codes->next(Customer::class, 'CLI');

            return Customer::create($data);
        });

        return $this->resource($customer->id)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $customer): CustomerResource
    {
        return $this->resource($customer);
    }

    public function update(Request $request, Workspace $workspace, string $customer): CustomerResource
    {
        $customer = Customer::findOrFail($customer);
        $data = $request->validate($this->rules('sometimes', $customer));
        $data['code'] ??= $customer->code;
        $customer->update($data);

        return $this->resource($customer->id);
    }

    public function destroy(Workspace $workspace, string $customer): Response
    {
        $customer = Customer::findOrFail($customer);
        References::forbid($customer, 'This customer has sales. Deactivate it instead.');
        $customer->delete();

        return response()->noContent();
    }

    private function resource(string $id): CustomerResource
    {
        return new CustomerResource(Customer::withBalance()->findOrFail($id));
    }

    /** @return array<string, mixed> */
    private function rules(string $presence, ?Customer $customer = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:191'],
            'code' => ['nullable', 'string', 'max:50', InWorkspace::unique('customers', 'code', $customer?->id)],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:191'],
            'address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:100'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'credit_limit' => ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
