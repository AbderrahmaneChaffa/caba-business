<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Models\Workspace;
use App\Services\PriceAdvisor;
use App\Services\ProfitReport;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\ValidationException;

/** Lecture seule : tout est calcule depuis les operations. */
class ProfitabilityController extends Controller
{
    private const MONTHS = 60;

    public function __construct(private readonly ProfitReport $report, private readonly PriceAdvisor $prices)
    {
    }

    public function overview(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->report->overview(...$this->period($request))]);
    }

    public function products(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', 'in:gross_profit,-gross_profit,revenue,-revenue,quantity,-quantity,margin_percentage,-margin_percentage'],
        ]);
        $products = $this->report->products(...$this->period($request));

        if ($text = $filters['search'] ?? null) {
            $pattern = '%' . addcslashes($text, '%_\\') . '%';
            $products->where(fn ($query) => collect(['code', 'name', 'name_fr', 'name_ar'])->each(fn (string $column) => $query->orWhere($column, 'ilike', $pattern)));
        }
        $sort = $filters['sort'] ?? '-gross_profit';
        $page = $products->orderByRaw(ltrim($sort, '-') . (str_starts_with($sort, '-') ? ' desc' : ' asc') . ' nulls last')->orderBy('id')->paginate($this->perPage($request));

        return $this->page($page, fn (object $row) => [
            ...Arr::except((array) $row, ['id', 'code', 'name', 'name_fr', 'name_ar', 'symbol', 'unit_type']),
            'product' => [...Arr::only((array) $row, ['id', 'code', 'name', 'name_fr', 'name_ar']), 'base_unit' => ['symbol' => $row->symbol, 'type' => $row->unit_type]],
        ]);
    }

    public function trips(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', 'in:departure_date,-departure_date,net_result,-net_result,expected_result,-expected_result,gross_profit,-gross_profit,margin_percentage,-margin_percentage,recovered_percentage,-recovered_percentage'],
        ]);
        $sort = $filters['sort'] ?? '-departure_date';
        $trips = $this->report->trips($this->prices)
            ->when($filters['search'] ?? null, fn ($query, $text) => $this->search($query, $text, ['code', 'name']))
            ->orderByRaw(ltrim($sort, '-') . (str_starts_with($sort, '-') ? ' desc' : ' asc') . ' nulls last')->orderBy('id')->paginate($this->perPage($request));

        return $this->page($trips, $this->row(...));
    }

    public function trip(Workspace $workspace, string $trip): JsonResponse
    {
        return response()->json(['data' => $this->row($this->report->trips($this->prices)->where('id', Trip::findOrFail($trip)->id)->firstOrFail())]);
    }

    /** @return array<string, mixed> */
    private function row(Trip $trip): array
    {
        return [
            ...Arr::except($trip->getAttributes(), ['workspace_id', 'deleted_at', 'id', 'code', 'name', 'status', 'departure_date', 'return_date']),
            'trip' => Arr::only($trip->getAttributes(), ['id', 'code', 'name', 'status', 'departure_date', 'return_date']),
        ];
    }

    /** @return array{string, string} les douze derniers mois, a defaut d'autre demande */
    private function period(Request $request): array
    {
        $asked = $request->validate(['from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from']]);
        $to = $asked['to'] ?? $this->today();
        $from = $asked['from'] ?? CarbonImmutable::parse($to)->startOfMonth()->subMonths(11)->toDateString();

        if ($from > $to || CarbonImmutable::parse($from)->addMonths(self::MONTHS)->toDateString() < $to) {
            throw ValidationException::withMessages(['from' => __('validation.period_too_long', ['years' => intdiv(self::MONTHS, 12)])]);
        }

        return [$from, $to];
    }

    private function page(LengthAwarePaginator $page, callable $row): JsonResponse
    {
        return response()->json([
            'data' => array_map($row, $page->items()),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }
}
