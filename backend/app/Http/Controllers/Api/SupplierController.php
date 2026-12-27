<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SupplierResource;
use App\Models\Supplier;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\CodeGenerator;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class SupplierController extends Controller
{
    public function __construct(private readonly CodeGenerator $codes)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'size:2'],
            'is_active' => ['nullable', 'in:0,1'],
            'sort' => ['nullable', 'in:name,-name,code,-code,created_at,-created_at'],
        ]);

        $suppliers = Supplier::with(['contacts', 'preferredCurrency'])
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, [
                'name', 'trade_name', 'code', 'city', 'phone', 'email',
            ]))
            ->when($filters['country'] ?? null, fn ($query, $country) => $query->where('country', $country))
            ->when(isset($filters['is_active']), fn ($query) => $query->where('is_active', $filters['is_active'] === '1'))
            ->tap(fn ($query) => $this->sort($query, $filters['sort'] ?? 'name'))
            ->paginate($this->perPage($request));

        return SupplierResource::collection($suppliers);
    }

    /** Tous les fournisseurs, sans pagination : listes deroulantes. */
    public function options(): JsonResponse
    {
        return response()->json(['data' => Supplier::orderBy('name')->get(['id', 'code', 'name', 'is_active', 'preferred_currency_id'])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules('required'));

        $supplier = DB::transaction(function () use ($data) {
            $data['code'] ??= $this->codes->next(Supplier::class, 'SUP');
            $supplier = Supplier::create(Arr::except($data, 'contacts'));
            $this->saveContacts($supplier, $data['contacts'] ?? []);

            return $supplier;
        });

        return $this->resource($supplier)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $supplier): SupplierResource
    {
        return $this->resource(Supplier::findOrFail($supplier));
    }

    public function update(Request $request, Workspace $workspace, string $supplier): SupplierResource
    {
        $supplier = Supplier::findOrFail($supplier);
        $data = $request->validate($this->rules('sometimes', $supplier));
        $data['code'] ??= $supplier->code;

        DB::transaction(function () use ($supplier, $data) {
            $supplier->update(Arr::except($data, 'contacts'));

            if (array_key_exists('contacts', $data)) {
                $this->saveContacts($supplier, $data['contacts'] ?? []);
            }
        });

        return $this->resource($supplier);
    }

    public function destroy(Workspace $workspace, string $supplier): Response
    {
        $supplier = Supplier::findOrFail($supplier);
        References::forbid($supplier, 'This supplier has products or purchases. Deactivate it instead.');
        $supplier->delete();

        return response()->noContent();
    }

    /**
     * @param  list<array<string, mixed>>  $contacts
     */
    private function saveContacts(Supplier $supplier, array $contacts): void
    {
        // Un seul contact principal ; a defaut de choix, le premier
        $primary = collect($contacts)->search(fn (array $contact) => $contact['is_primary'] ?? false) ?: 0;

        $this->syncChildren($supplier->contacts(), array_map(
            fn (array $contact, int $index) => [...$contact, 'is_primary' => $index === $primary],
            $contacts,
            array_keys($contacts),
        ), 'contacts');
    }

    private function resource(Supplier $supplier): SupplierResource
    {
        return new SupplierResource($supplier->refresh()->load(['contacts', 'preferredCurrency']));
    }

    private function rules(string $presence, ?Supplier $supplier = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:191'],
            'code' => ['nullable', 'string', 'max:50', InWorkspace::unique('suppliers', 'code', $supplier?->id)],
            'trade_name' => ['nullable', 'string', 'max:191'],
            'country' => ['nullable', 'string', 'regex:/^[A-Z]{2}$/'],
            'city' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:1000'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:191'],
            // http(s) seulement : l'adresse devient un lien dans l'interface
            'website' => ['nullable', 'url:http,https', 'max:191'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'payment_terms' => ['nullable', 'string', 'max:191'],
            'preferred_currency_id' => ['nullable', ...InWorkspace::shared('currencies')],
            'credit_limit' => ['nullable', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'is_active' => ['sometimes', 'boolean'],
            'contacts' => ['sometimes', 'array', 'list', 'max:20'],
            'contacts.*.id' => ['sometimes', 'nullable', 'uuid'],
            'contacts.*.name' => ['required', 'string', 'max:191'],
            'contacts.*.position' => ['nullable', 'string', 'max:100'],
            'contacts.*.phone' => ['nullable', 'string', 'max:50'],
            'contacts.*.mobile' => ['nullable', 'string', 'max:50'],
            'contacts.*.whatsapp' => ['nullable', 'string', 'max:50'],
            'contacts.*.email' => ['nullable', 'email', 'max:191'],
            'contacts.*.is_primary' => ['sometimes', 'boolean'],
            'contacts.*.notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
