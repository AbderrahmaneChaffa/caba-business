<?php

namespace Database\Seeders\Demo;

use App\Demo\DemoWorld;
use Carbon\CarbonImmutable;

/** Depenses des voyages, reparties sur les produits, et frais generaux de chaque mois. */
final class ExpenseSeeder
{
    public function run(DemoWorld $world, DemoData $data): void
    {
        foreach ($data->trade['trips'] as $code => [, , , $departure, , , , , $expenses]) {
            foreach ($expenses as [$category, $vendor, $offset, $currency, $amount, $method]) {
                $day = $departure - $offset;
                // Les taxis sont saisis par l'employe : le proprietaire les approuve le lendemain
                $isStaff = str_starts_with($vendor, 'Taxis');
                $world->on($day, '19:00', function () use ($world, $code, $category, $vendor, $currency, $amount, $method, $day, $isStaff): void {
                    $expense = $world->api->post('expenses', [
                        'trip_id' => $world->id($code), 'expense_category_id' => $world->id($category), 'vendor' => $vendor, 'expense_date' => $world->today(),
                        'currency_id' => $world->id($currency), 'amount' => $amount, ...($isStaff ? [] : ['allocation_type' => $method]),
                    ], $isStaff ? 'staff' : ($world->chance(50) ? 'admin' : 'owner'));
                    // Celle du voyage en cours attend encore
                    if ($isStaff && $code !== 'VOY-08') {
                        $world->on($day - 1, '08:45', function () use ($world, $expense, $method): void {
                            $world->api->put("expenses/{$expense['id']}/allocation", ['allocation_type' => $method]);
                            $world->api->put("expenses/{$expense['id']}/approve", []);
                        });
                    }
                });
            }
        }

        foreach (range(325, 0) as $day) {
            $date = CarbonImmutable::parse($world->day($day));
            foreach ($data->trade['overheads'] as [$category, $vendor, $amount, $dayOfMonth]) {
                if ($date->day === $dayOfMonth) {
                    $world->on($day, '09:10', fn () => $world->api->post('expenses', [
                        'expense_category_id' => $world->id($category), 'vendor' => $vendor, 'expense_date' => $world->today(), 'currency_id' => $world->id('DZD'), 'amount' => $amount,
                    ], 'admin'));
                }
            }
        }
        $world->on(2, '18:10', fn () => $world->api->post('expenses', [
            'expense_category_id' => $world->id('office-administrative'), 'vendor' => 'Sacs et rouleaux d’étiquettes', 'expense_date' => $world->today(), 'currency_id' => $world->id('DZD'), 'amount' => '8600',
        ], 'staff'));
    }
}
