<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\WarehouseResource;
use App\Market\ListingService;
use App\Models\Store;
use App\Models\Warehouse;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\CodeGenerator;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class WarehouseController extends Controller
{
    public function __construct(private readonly ListingService $listings)
    {
    }

    public function index(): AnonymousResourceCollection
    {
        return WarehouseResource::collection($this->withStock()->orderByDesc('is_default')->orderByDesc('is_active')->orderBy('name')->orderBy('id')->get());
    }

    public function store(Request $request, CodeGenerator $codes): JsonResponse
    {
        $data = $request->validate($this->rules('required'));
        $warehouse = DB::transaction(function () use ($data, $codes) {
            $code = $codes->next(Warehouse::class, 'DEP');
            $data['code'] ??= $code;
            // Le premier depot est forcement celui par defaut
            $data['is_default'] = ($data['is_default'] ?? false) || !Warehouse::where('is_default', true)->exists();

            return $this->save(new Warehouse(), $data);
        });

        return (new WarehouseResource($this->withStock()->find($warehouse->id)))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $warehouse): WarehouseResource
    {
        $id = Warehouse::findOrFail($warehouse)->id;
        $data = $request->validate($this->rules('sometimes', $id));

        DB::transaction(function () use ($id, $data) {
            $warehouse = Warehouse::lockForUpdate()->findOrFail($id);
            $becomesDefault = $data['is_default'] ?? $warehouse->is_default;

            if (($warehouse->is_default && !$becomesDefault) || ($becomesDefault && !($data['is_active'] ?? $warehouse->is_active))) {
                throw new ApiException(409, 'DEFAULT_WAREHOUSE', 'Choose another default warehouse first.');
            }
            if ($warehouse->is_active && !($data['is_active'] ?? true) && $warehouse->batches()->owned()->exists()) {
                throw new ApiException(409, 'STOCK_NOT_EMPTY', 'Move the goods out of this warehouse first.');
            }
            $this->save($warehouse, $data);
        });

        return new WarehouseResource($this->withStock()->find($id));
    }

    public function destroy(Workspace $workspace, string $warehouse): Response
    {
        $warehouse = Warehouse::findOrFail($warehouse);
        if ($warehouse->is_default) {
            throw new ApiException(409, 'DEFAULT_WAREHOUSE', 'Choose another default warehouse first.');
        }
        References::forbid($warehouse, 'This warehouse has been used. Deactivate it instead.');
        $warehouse->delete();

        return response()->noContent();
    }

    /** @param  array<string, mixed>  $data */
    private function save(Warehouse $warehouse, array $data): Warehouse
    {
        $isNewDefault = ($data['is_default'] ?? false) && !$warehouse->is_default;
        if ($isNewDefault) {
            Warehouse::where('is_default', true)->get()->each->update(['is_default' => false]);
        }
        $warehouse->fill($data)->save();

        // La boutique en ligne sans depot choisi expedie depuis le depot par defaut
        if ($isNewDefault && $store = Store::whereNull('warehouse_id')->first()) {
            $this->listings->warehouseChanged($store);
        }

        return $warehouse;
    }

    private function withStock()
    {
        return Warehouse::query()->withCount(['batches as products_count' => fn ($query) => $query->owned()->select(DB::raw('count(distinct product_id)'))]);
    }

    /** @return array<string, mixed> */
    private function rules(string $presence, ?string $id = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:100', InWorkspace::unique('warehouses', 'name', $id)],
            'code' => ['sometimes', 'required', 'string', 'max:50', InWorkspace::unique('warehouses', 'code', $id, softDeletes: false)],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'manager_name' => ['nullable', 'string', 'max:100'],
            'manager_phone' => ['nullable', 'string', 'max:50'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
