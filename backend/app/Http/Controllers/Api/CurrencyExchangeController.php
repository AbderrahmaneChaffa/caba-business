<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CurrencyExchangeResource;
use App\Models\CurrencyExchange;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Services\ExchangeNotebook;
use App\Services\ExchangeRateService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class CurrencyExchangeController extends Controller
{
    private const RELATIONS = ['trip', 'paidCurrency', 'receivedCurrency', 'createdBy', 'cancelledBy'];

    public function __construct(
        private readonly ExchangeNotebook $notebook,
        private readonly ExchangeRateService $rates,
    ) {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        return CurrencyExchangeResource::collection($this->filtered($request)->with(self::RELATIONS)
            ->orderByDesc('exchange_date')->orderByDesc('code')->orderBy('id')
            ->paginate($this->perPage($request)));
    }

    /** Taux moyen et cout du change par devise, avec les memes filtres que la liste. */
    public function summary(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->notebook->summary($this->filtered($request))]);
    }

    public function show(Workspace $workspace, string $currencyExchange): CurrencyExchangeResource
    {
        return new CurrencyExchangeResource(CurrencyExchange::with(self::RELATIONS)->findOrFail($currencyExchange));
    }

    public function store(Request $request): JsonResponse
    {
        $base = $this->rates->base();
        $request->mergeIfMissing(['paid_currency_id' => $base->id]);

        $rules = [
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'exchange_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:' . $this->today()],
            'paid_currency_id' => ['required', ...InWorkspace::shared('currencies')],
            'paid_amount' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            // Valeur en dinars de la devise remise ; a defaut, celle connue a cette date
            'paid_rate' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'received_currency_id' => ['required', ...InWorkspace::shared('currencies'), Rule::notIn([$base->id]), 'different:paid_currency_id'],
            'received_amount' => ['required', 'decimal:0,6', 'gt:0', 'lt:1000000000000'],
            'official_rate' => ['nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'provider' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
        $exchange = $this->once($request, CurrencyExchange::class, fn () => $this->notebook->record($request->validate($rules), $request->user()));

        return (new CurrencyExchangeResource($exchange->refresh()->load(self::RELATIONS)))->response()->setStatusCode(201);
    }

    /** Seules les informations annexes se completent apres coup, jamais les montants. */
    public function update(Request $request, Workspace $workspace, string $currencyExchange): CurrencyExchangeResource
    {
        $exchange = CurrencyExchange::valid()->findOrFail($currencyExchange);
        $exchange->update($request->validate([
            'official_rate' => ['sometimes', 'nullable', 'decimal:0,8', 'gt:0', 'lt:1000000000'],
            'provider' => ['sometimes', 'nullable', 'string', 'max:150'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]));

        return new CurrencyExchangeResource($exchange->refresh()->load(self::RELATIONS));
    }

    public function cancel(Request $request, Workspace $workspace, string $currencyExchange): CurrencyExchangeResource
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return new CurrencyExchangeResource(
            $this->notebook->cancel($currencyExchange, $data['reason'], $request->user())->load(self::RELATIONS)
        );
    }

    /** @return Builder<CurrencyExchange> */
    private function filtered(Request $request): Builder
    {
        $filters = $request->validate([
            'trip_id' => ['nullable', ...InWorkspace::owned('trips', true)],
            'currency_id' => ['nullable', ...InWorkspace::shared('currencies')],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return CurrencyExchange::query()
            ->when($filters['trip_id'] ?? null, fn ($query, $id) => $query->where('trip_id', $id))
            ->when($filters['currency_id'] ?? null, fn ($query, $id) => $query->where('received_currency_id', $id))
            ->when($filters['from'] ?? null, fn ($query, $date) => $query->where('exchange_date', '>=', $date))
            ->when($filters['to'] ?? null, fn ($query, $date) => $query->where('exchange_date', '<=', $date));
    }
}
