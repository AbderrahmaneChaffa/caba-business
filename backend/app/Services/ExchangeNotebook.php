<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Currency;
use App\Models\CurrencyExchange;
use App\Models\ExchangeRate;
use App\Models\Trip;
use App\Models\User;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Carnet de change (FINANCIAL_BUSINESS_RULES, section 9).
 *
 *   taux effectif   = dinars payes / devise recue                    25 000 / 100 = 250
 *   cout du change  = dinars payes - (devise recue x taux officiel)  25 000 - 24 000 = 1 000
 *   ecart           = cout / (devise recue x taux officiel)          4,17 %
 */
class ExchangeNotebook
{
    /** Au-dela, la saisie est une erreur et ne tient pas dans la base. */
    private const MAX_RATE = 1_000_000_000;

    public function __construct(
        private readonly ExchangeRateService $rates,
        private readonly CodeGenerator $codes,
    ) {
    }

    /**
     * Enregistre l'operation et le taux paye qui en decoule. Une operation rattachee a un voyage
     * ne fixe le taux que de ce voyage.
     *
     * @param  array<string, mixed>  $data
     */
    public function record(array $data, User $user): CurrencyExchange
    {
        $trip = Trip::open($data['trip_id'] ?? null);
        $paid = Currency::findOrFail($data['paid_currency_id']);
        $received = Currency::findOrFail($data['received_currency_id']);
        $date = $data['exchange_date'];

        // Devise remise contre une autre (euros contre livres turques) : sa valeur en dinars est celle payee pour l'obtenir
        $paidRate = $paid->is_base ? '1' : $data['paid_rate'] ?? $this->rates->suggest($paid, $date, $trip)['rate']
            ?? throw new ApiException(422, 'RATE_MISSING', "No exchange rate for {$paid->code} on or before {$date}.");
        $dzd = BigDecimal::of($data['paid_amount'])->multipliedBy($paidRate);
        $effective = $dzd->dividedBy($data['received_amount'], ExchangeRateService::RATE_SCALE, RoundingMode::HalfEven);

        if ($effective->isZero() || $effective->isGreaterThanOrEqualTo(self::MAX_RATE)
            || $dzd->isGreaterThanOrEqualTo('1000000000000')) {
            throw ValidationException::withMessages(['received_amount' => __('validation.exchange_unrealistic')]);
        }

        return DB::transaction(function () use ($data, $user, $trip, $received, $date, $paidRate, $dzd, $effective) {
            $exchange = CurrencyExchange::create([
                ...$data,
                'code' => $this->codes->next(CurrencyExchange::class, 'EXC'),
                'paid_rate' => (string) $paidRate,
                'amount_dzd' => (string) $this->rates->amount($dzd),
                'effective_rate' => (string) $effective,
                'official_rate' => $data['official_rate'] ?? $this->rates->official($received, $date)?->rate,
                'created_by' => $user->id,
            ]);

            ExchangeRate::create([
                'trip_id' => $trip?->id,
                'from_currency_id' => $received->id,
                'to_currency_id' => $this->rates->base()->id,
                'rate_type' => 'actual',
                'rate' => (string) $effective,
                'rate_date' => $date,
                'source' => $exchange->code,
                'source_type' => 'currency_exchange',
                'source_id' => $exchange->id,
                'created_by' => $user->id,
            ]);

            return $exchange;
        });
    }

    /** L'operation reste visible ; ni elle ni son taux ne comptent plus. */
    public function cancel(string $id, string $reason, User $user): CurrencyExchange
    {
        return DB::transaction(function () use ($id, $reason, $user) {
            $exchange = CurrencyExchange::lockForUpdate()->findOrFail($id);

            if ($exchange->cancelled_at) {
                throw new ApiException(409, 'ALREADY_CANCELLED', 'This operation is already cancelled.');
            }

            $exchange->update(['cancelled_at' => now(), 'cancelled_by' => $user->id, 'cancel_reason' => $reason]);

            return $exchange;
        });
    }

    /**
     * Cout d'une operation face au taux officiel. Null si ce taux n'est pas connu.
     *
     * @return array{amount: string, percent: string}|null
     */
    public function cost(CurrencyExchange $exchange): ?array
    {
        return $exchange->official_rate === null
            ? null
            : $this->gap($exchange->amount_dzd, BigDecimal::of($exchange->received_amount)->multipliedBy($exchange->official_rate));
    }

    /**
     * Par devise recue : quantite obtenue, dinars payes, taux moyen et cout face au taux officiel.
     *
     * @param  Builder<CurrencyExchange>  $exchanges
     * @return Collection<int, array<string, mixed>>
     */
    public function summary(Builder $exchanges): Collection
    {
        $currencies = Currency::withoutGlobalScopes()->get()->keyBy('id');

        return $exchanges->valid()->reorder()->groupBy('received_currency_id')
            ->selectRaw(<<<'SQL'
                received_currency_id, count(*) as operations,
                sum(received_amount) as received, sum(amount_dzd) as dzd,
                sum(amount_dzd) filter (where official_rate is not null) as compared_dzd,
                sum(received_amount * official_rate) as official_dzd,
                count(*) filter (where official_rate is null) as without_official
                SQL)
            ->toBase()->get()
            ->map(fn (object $row) => [
                'currency' => $currencies[$row->received_currency_id]->code,
                'currency_id' => $row->received_currency_id,
                'operations' => (int) $row->operations,
                'received_amount' => $row->received,
                'amount_dzd' => $row->dzd,
                'average_rate' => (string) BigDecimal::of($row->dzd)->dividedBy($row->received, ExchangeRateService::RATE_SCALE, RoundingMode::HalfEven),
                'cost' => $row->official_dzd === null ? null : $this->gap($row->compared_dzd, BigDecimal::of($row->official_dzd)),
                'without_official' => (int) $row->without_official,
            ])
            ->sortBy('currency')->values();
    }

    /** @return array{amount: string, percent: string} */
    private function gap(string $paid, BigDecimal $official): array
    {
        $cost = BigDecimal::of($paid)->minus($official);

        return [
            'amount' => (string) $this->rates->amount($cost),
            'percent' => (string) $cost->multipliedBy(100)->dividedBy($official, 2, RoundingMode::HalfEven),
        ];
    }
}
