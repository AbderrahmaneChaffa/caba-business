<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\Currency;
use App\Models\ExchangeRate;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Taux et conversions (FINANCIAL_BUSINESS_RULES, sections 1 et 9).
 *
 * Un taux se lit « 1 unite de la devise = X dinars ». Le dinar est toujours la devise de base.
 * Un taux enregistre ne change jamais : une correction est un nouveau taux.
 */
class ExchangeRateService
{
    public const AMOUNT_SCALE = 6;

    public const RATE_SCALE = 8;

    /** A date egale, le taux reellement paye prime sur un taux fixe a la main, puis sur le taux officiel. */
    private const PRIORITY = "case rate_type when 'actual' then 0 when 'custom' then 1 else 2 end";

    public function base(): Currency
    {
        return Currency::whereNull('workspace_id')->where('is_base', true)->firstOrFail();
    }

    /**
     * Taux applicable a une date : le plus recent dont la date n'est pas posterieure.
     */
    public function applicable(Currency $currency, string $date): ?ExchangeRate
    {
        return $this->history($date)->where('from_currency_id', $currency->id)->first();
    }

    /**
     * Dernier taux applicable et dernier taux officiel de chaque devise, avec l'ecart entre les deux.
     *
     * @return Collection<int, array{currency: Currency, rate: ?ExchangeRate, official: ?ExchangeRate, gap_percent: ?string}>
     */
    public function current(string $date): Collection
    {
        $latest = fn (Builder $query) => $query
            ->reorder()
            ->selectRaw('distinct on (from_currency_id) exchange_rates.*')
            ->orderBy('from_currency_id')
            ->orderByDesc('rate_date')->orderByRaw(self::PRIORITY)->orderByDesc('created_at')
            ->get()->keyBy('from_currency_id');

        $rates = $latest($this->history($date));
        $officials = $latest($this->history($date)->where('rate_type', 'official'));

        return Currency::where('is_base', false)->orderBy('sort_order')->orderBy('code')->get()
            ->filter(fn (Currency $currency) => $currency->is_active || $rates->has($currency->id))
            ->map(fn (Currency $currency) => [
                'currency' => $currency,
                'rate' => $rate = $rates->get($currency->id),
                'official' => $official = $officials->get($currency->id),
                'gap_percent' => $rate && $official && !$rate->is($official) ? $this->gap($rate, $official) : null,
            ])
            ->values();
    }

    /**
     * @return array{amount: BigDecimal, rate: BigDecimal, from_rate: ?ExchangeRate, to_rate: ?ExchangeRate}
     */
    public function convert(BigDecimal $amount, Currency $from, Currency $to, string $date): array
    {
        if ($from->is($to)) {
            return ['amount' => $this->amount($amount), 'rate' => BigDecimal::one(), 'from_rate' => null, 'to_rate' => null];
        }

        $fromRate = $from->is_base ? null : $this->require($from, $date);
        $toRate = $to->is_base ? null : $this->require($to, $date);
        $inBase = $amount->multipliedBy($fromRate->rate ?? 1);
        $divisor = BigDecimal::of($toRate->rate ?? 1);

        return [
            // Un seul arrondi, a la fin : le taux croise arrondi n'entre pas dans le calcul
            'amount' => $inBase->dividedBy($divisor, self::AMOUNT_SCALE, RoundingMode::HalfEven),
            'rate' => BigDecimal::of($fromRate->rate ?? 1)->dividedBy($divisor, self::RATE_SCALE, RoundingMode::HalfEven),
            'from_rate' => $fromRate,
            'to_rate' => $toRate,
        ];
    }

    public function amount(BigDecimal $value): BigDecimal
    {
        return $value->toScale(self::AMOUNT_SCALE, RoundingMode::HalfEven);
    }

    private function require(Currency $currency, string $date): ExchangeRate
    {
        return $this->applicable($currency, $date)
            ?? throw new ApiException(422, 'RATE_MISSING', "No exchange rate for {$currency->code} on or before {$date}.");
    }

    private function history(string $date): Builder
    {
        // Le taux d'une transaction ne vaut que pour elle
        return ExchangeRate::where('to_currency_id', $this->base()->id)
            ->where('rate_type', '<>', 'transaction')
            ->where('rate_date', '<=', $date)
            ->orderByDesc('rate_date')->orderByRaw(self::PRIORITY)->orderByDesc('created_at');
    }

    /** (reel - officiel) / officiel x 100, section 9.4. */
    private function gap(ExchangeRate $rate, ExchangeRate $official): string
    {
        return (string) BigDecimal::of($rate->rate)->minus($official->rate)->multipliedBy(100)
            ->dividedBy($official->rate, 2, RoundingMode::HalfEven);
    }
}
