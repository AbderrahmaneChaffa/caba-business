<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\TripResource;
use App\Models\Trip;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\CodeGenerator;
use App\Services\PlanLimits;
use App\Services\TripSummary;
use App\Support\References;
use Brick\Math\BigDecimal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TripController extends Controller
{
    private const RELATIONS = ['currency', 'budgets.category', 'createdBy'];

    public function __construct(
        private readonly CodeGenerator $codes,
        private readonly PlanLimits $limits,
    ) {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(array_keys(Trip::TRANSITIONS))],
            'country' => ['nullable', 'string', 'size:2'],
            'sort' => ['nullable', 'in:name,-name,code,-code,departure_date,-departure_date,created_at,-created_at'],
        ]);

        $trips = Trip::with('currency')
            ->when($filters['search'] ?? null, fn ($query, $search) => $this->search($query, $search, [
                'name', 'code', 'destination_city', 'departure_city',
            ]))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['country'] ?? null, fn ($query, $country) => $query->where('destination_country', $country))
            // Les voyages sans date sont en preparation : en tete
            ->when(!isset($filters['sort']), fn ($query) => $query->orderByRaw('departure_date desc nulls first'))
            ->tap(fn ($query) => $this->sort($query, $filters['sort'] ?? '-code'))
            ->paginate($this->perPage($request));

        return TripResource::collection($trips);
    }

    /** Voyages auxquels rattacher une operation, sans pagination : listes deroulantes. */
    public function options(): JsonResponse
    {
        return response()->json([
            'data' => Trip::orderByRaw('departure_date desc nulls first')->orderByDesc('code')
                ->get(['id', 'code', 'name', 'status', 'currency_id']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $trip = DB::transaction(function () use ($data, $request) {
            $this->limits->ensureRoomFor('max_trips', Trip::query());
            $data['code'] ??= $this->codes->next(Trip::class, 'TRP');
            $trip = Trip::create([...Arr::except($data, 'budgets'), 'created_by' => $request->user()->id]);
            $this->syncChildren($trip->budgets(), $data['budgets'] ?? [], 'budgets', 'expense_category_id');

            return $trip;
        });

        return $this->resource($trip)->response()->setStatusCode(201);
    }

    public function show(Workspace $workspace, string $trip): TripResource
    {
        return $this->resource(Trip::findOrFail($trip));
    }

    public function summary(TripSummary $summary, Workspace $workspace, string $trip): JsonResponse
    {
        return response()->json(['data' => $summary->of(Trip::findOrFail($trip))]);
    }

    public function update(Request $request, Workspace $workspace, string $trip): TripResource
    {
        $trip = Trip::findOrFail($trip);
        $data = $this->validated($request, $trip);
        $data['code'] ??= $trip->code;

        DB::transaction(function () use ($trip, $data) {
            $trip->update(Arr::except($data, 'budgets'));

            if (array_key_exists('budgets', $data)) {
                $this->syncChildren($trip->budgets(), $data['budgets'] ?? [], 'budgets', 'expense_category_id');
            }
        });

        return $this->resource($trip);
    }

    public function updateStatus(Request $request, Workspace $workspace, string $trip): TripResource
    {
        $status = $request->validate(['status' => ['required', Rule::in(array_keys(Trip::TRANSITIONS))]])['status'];

        $trip = DB::transaction(function () use ($trip, $status) {
            $trip = Trip::lockForUpdate()->findOrFail($trip);

            if ($trip->status !== $status && !in_array($status, Trip::TRANSITIONS[$trip->status], true)) {
                throw new ApiException(409, 'INVALID_TRANSITION', "A trip cannot go from {$trip->status} to {$status}.");
            }

            $trip->update(['status' => $status]);

            return $trip;
        });

        return $this->resource($trip);
    }

    public function destroy(Workspace $workspace, string $trip): Response
    {
        $trip = Trip::findOrFail($trip);
        References::forbid($trip, 'This trip has operations. Cancel it instead.');
        $trip->delete();

        return response()->noContent();
    }

    private function resource(Trip $trip): TripResource
    {
        return new TripResource($trip->refresh()->load(self::RELATIONS));
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Trip $trip = null): array
    {
        $presence = $trip ? 'sometimes' : 'required';
        $data = $request->validate([
            'name' => [$presence, 'string', 'max:191'],
            'code' => ['nullable', 'string', 'max:50', InWorkspace::unique('trips', 'code', $trip?->id)],
            'destination_country' => [$presence, 'string', 'regex:/^[A-Z]{2}$/'],
            'destination_city' => ['nullable', 'string', 'max:100'],
            'departure_city' => ['nullable', 'string', 'max:100'],
            'departure_date' => ['nullable', 'date_format:Y-m-d'],
            'return_date' => ['nullable', 'date_format:Y-m-d'],
            'currency_id' => [$presence, ...InWorkspace::shared('currencies')],
            'budget_amount' => ['sometimes', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
            'description' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'budgets' => ['sometimes', 'array', 'list', 'max:50'],
            'budgets.*.expense_category_id' => ['required', 'distinct', ...InWorkspace::shared('expense_categories')],
            'budgets.*.budgeted_amount' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'budgets.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $departure = array_key_exists('departure_date', $data) ? $data['departure_date'] : $trip?->departure_date?->toDateString();
        $return = array_key_exists('return_date', $data) ? $data['return_date'] : $trip?->return_date?->toDateString();

        if ($departure && $return && $return < $departure) {
            throw ValidationException::withMessages(['return_date' => __('validation.return_before_departure')]);
        }

        $this->ensureBudgetHolds($data, $trip);

        return $data;
    }

    /** Le budget total comprend la marchandise : les categories de depenses ne peuvent pas le depasser. */
    private function ensureBudgetHolds(array $data, ?Trip $trip): void
    {
        $total = BigDecimal::of($data['budget_amount'] ?? $trip?->budget_amount ?? 0);
        $lines = $data['budgets'] ?? $trip?->budgets->toArray() ?? [];
        $detailed = array_reduce($lines, fn (BigDecimal $sum, array $line) => $sum->plus($line['budgeted_amount']), BigDecimal::zero());

        if ($detailed->isGreaterThan($total)) {
            throw ValidationException::withMessages(['budget_amount' => __('validation.budget_too_small')]);
        }
    }
}
