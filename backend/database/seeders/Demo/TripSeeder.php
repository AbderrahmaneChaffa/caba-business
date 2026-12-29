<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;

/** Taux officiels, voyages, budgets et operations de change. */
final class TripSeeder
{
    public function run(DemoWorld $world, DemoData $data): void
    {
        foreach ($data->trade['rates'] as $day => $rates) {
            $world->on($day, '09:15', function () use ($world, $rates): void {
                foreach (array_combine(['EUR', 'USD', 'CNY', 'TRY'], $rates) as $currency => $rate) {
                    $world->api->post('exchange-rates', [
                        'currency_id' => $world->id($currency), 'rate_type' => 'official', 'rate' => $rate, 'rate_date' => $world->today(), 'source' => 'Relevé fictif',
                    ], 'accountant');
                }
            });
        }

        foreach ($data->trade['trips'] as $code => $trip) {
            $this->trip($world, $data, $code, $trip);
        }
    }

    /** @param  array<int, mixed>  $trip */
    private function trip(DemoWorld $world, DemoData $data, string $code, array $trip): void
    {
        [$name, $country, $city, $departure, $return, $currency, $state, , $expenses] = $trip;

        $world->on($departure + 25, '11:00', function () use ($world, $data, $code, $name, $country, $city, $departure, $return, $currency): void {
            [$budget, $lines] = $data->budget($code);
            $world->ids[$code] = $world->api->post('trips', [
                'code' => $code, 'name' => $name, 'destination_country' => $country, 'destination_city' => $city, 'departure_city' => 'Oran',
                'departure_date' => $world->day($departure), 'return_date' => $world->day($return), 'currency_id' => $world->id($currency), 'budget_amount' => $budget,
                'budgets' => array_map(fn (string $slug, string $amount) => ['expense_category_id' => $world->id($slug), 'budgeted_amount' => $amount], array_keys($lines), $lines),
            ], 'manager')['id'];
        });

        // Avant le depart, les dinars deviennent la devise du voyage ; sur place, une partie devient la monnaie locale
        $operations = $data->exchanges($code);
        $bought = 0;
        foreach ($operations as $operation) {
            [$day, $time, $provider] = $operation['paid'] === 'DZD'
                ? [$departure + (++$bought === 1 ? 15 : 3), '10:30', 'Bureau de change (fictif)']
                : [$departure, '17:00', "Bureau de change, {$city} (fictif)"];
            $world->on($day, $time, fn () => $world->api->post('currency-exchanges', [
                'trip_id' => $world->id($code), 'exchange_date' => $world->today(), 'provider' => $provider,
                'paid_currency_id' => $world->id($operation['paid']), 'paid_amount' => $operation['amount'],
                'received_currency_id' => $world->id($operation['received']), 'received_amount' => $operation['quantity'],
            ], 'manager'));
        }

        $status = fn (string $status) => fn () => $world->api->put("trips/{$world->id($code)}/status", ['status' => $status], 'manager');
        $world->on($departure, '07:00', $status('in_progress'));
        if ($state === 'completed') {
            // Cloture une fois la derniere depense connue
            $world->on(min($return, $departure - max(array_column($expenses, 2))) - 1, '18:00', $status('completed'));
        }
    }
}
