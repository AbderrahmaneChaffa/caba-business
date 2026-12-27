<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\CurrencyResource;
use App\Http\Resources\ExchangeRateResource;
use App\Models\Currency;
use App\Models\ExchangeRate;
use App\Models\Trip;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\ExchangeRateService;
use App\Support\References;
use Brick\Math\BigDecimal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Historique des taux. Aucun taux n'est modifiable : une correction s'enregistre comme un nouveau taux,
 * et les calculs passes restent reproductibles.
 */
class ExchangeRateController extends Controller
{
    public function __construct(private readonly ExchangeRateService $rates)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'currency_id' => ['nullable', ...InWorkspace::shared('currencies')],
            'rate_type' => ['nullable', 'in:official,actual,custom,transaction'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
        ]);

        $rates = ExchangeRate::valid()->with(['fromCurrency', 'createdBy', 'trip'])
            ->when($filters['trip_id'] ?? null, fn ($query, $id) => $query->where('trip_id', $id))
            ->when($filters['currency_id'] ?? null, fn ($query, $id) => $query->where('from_currency_id', $id))
            ->when($filters['rate_type'] ?? null, fn ($query, $type) => $query->where('rate_type', $type))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('rate_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('rate_date', '<=', $date))
            ->orderByDesc('rate_date')->orderByDesc('created_at')->orderBy('id')
            ->paginate($this->perPage($request));

        return ExchangeRateResource::collection($rates);
    }

    /** Taux applicables a une date (aujourd'hui par defaut). */
    public function current(Request $request): JsonResponse
    {
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $date = $request->input('date') ?? $this->today();
        $rate = fn (?ExchangeRate $rate) => $rate ? new ExchangeRateResource($rate) : null;

        return response()->json([
            'data' => $this->rates->current($date)->map(fn (array $line) => [
                'currency' => new CurrencyResource($line['currency']),
                'rate' => $rate($line['rate']),
                'official' => $rate($line['official']),
                'gap_percent' => $line['gap_percent'],
            ]),
            'meta' => ['date' => $date, 'base_currency' => $this->rates->base()->code],
        ]);
    }

    /** Taux propose pour une operation, avec sa provenance. Null si aucun n'est connu a cette date. */
    public function suggest(Request $request): JsonResponse
    {
        $data = $request->validate([
            'currency_id' => ['required', ...InWorkspace::shared('currencies')],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $currency = Currency::findOrFail($data['currency_id']);
        $date = $data['date'] ?? $this->today();
        $trip = isset($data['trip_id']) ? Trip::findOrFail($data['trip_id']) : null;
        $suggestion = $this->rates->suggest($currency, $date, $trip);

        return response()->json(['data' => [
            'rate' => $suggestion['rate'] ?? null,
            'origin' => $suggestion['origin'] ?? null,
            'official_rate' => $currency->is_base ? null : $this->rates->official($currency, $date)?->rate,
        ]]);
    }

    public function convert(Request $request): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'decimal:0,6', 'gte:0', 'lt:1000000000000'],
            'from' => ['required', ...InWorkspace::shared('currencies')],
            'to' => ['required', ...InWorkspace::shared('currencies')],
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $date = $data['date'] ?? $this->today();
        $from = Currency::findOrFail($data['from']);
        $to = Currency::findOrFail($data['to']);
        $result = $this->rates->convert(BigDecimal::of((string) $data['amount']), $from, $to, $date);

        return response()->json(['data' => [
            'amount' => (string) $data['amount'],
            'from' => $from->code,
            'to' => $to->code,
            'date' => $date,
            'result' => (string) $result['amount'],
            'rate' => (string) $result['rate'],
            'from_rate' => $result['from_rate'] ? new ExchangeRateResource($result['from_rate']) : null,
            'to_rate' => $result['to_rate'] ? new ExchangeRateResource($result['to_rate']) : null,
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $base = $this->rates->base();
        $data = $request->validate([
            'currency_id' => ['required', ...InWorkspace::shared('currencies'), Rule::notIn([$base->id])],
            // « transaction » est reserve aux taux enregistres par un achat, une depense ou une vente
            // Un taux officiel est le meme pour tous les voyages
            'rate_type' => ['required', $request->filled('trip_id') ? 'in:actual,custom' : 'in:official,actual,custom'],
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'rate' => ['required', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'rate_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'source' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $duplicate = $data['rate_type'] === 'official' && ExchangeRate::where('rate_type', 'official')
            ->where('from_currency_id', $data['currency_id'])->where('rate_date', $data['rate_date'])->exists();

        if ($duplicate) {
            throw ValidationException::withMessages(['rate_date' => __('validation.official_rate_exists')]);
        }

        Trip::open($data['trip_id'] ?? null);

        $rate = ExchangeRate::create([
            'from_currency_id' => $data['currency_id'],
            'to_currency_id' => $base->id,
            'created_by' => $request->user()->id,
            ...collect($data)->except('currency_id'),
        ]);

        return (new ExchangeRateResource($rate->refresh()->load(['fromCurrency', 'createdBy', 'trip'])))->response()->setStatusCode(201);
    }

    /** Correction d'une erreur de saisie, tant que rien n'utilise ce taux. */
    public function destroy(Workspace $workspace, string $exchangeRate): Response
    {
        $rate = ExchangeRate::findOrFail($exchangeRate);

        if ($rate->source_id) {
            throw new ApiException(409, 'IN_USE', 'This rate comes from an operation. Cancel the operation instead.');
        }

        References::forbid($rate, 'This rate is used by a transaction and must be kept.');
        $rate->delete();

        return response()->noContent();
    }
}
