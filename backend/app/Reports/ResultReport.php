<?php

namespace App\Reports;

use App\Models\Role;
use App\Services\ProfitReport;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/** Resultat mois par mois. Chaque colonne s'ouvre sur le rapport qui la detaille, pour le meme mois. */
class ResultReport extends Report
{
    public const SECTION = 'result';
    public const GROUPS = ['month'];
    public const HAS_OPERATIONS = false;

    private const AMOUNTS = ['revenue', 'cost_of_goods', 'late_costs', 'stock_losses', 'other_expenses', 'net_profit'];

    public function __construct(Role $role, private readonly ProfitReport $profit)
    {
        parent::__construct($role);
    }

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('manage_profitability') && $role->hasPermissionTo('manage_landed_costs');
    }

    public function chart(Criteria $criteria): array
    {
        return ['revenue', 'net_profit'];
    }

    protected function details(Criteria $criteria): array
    {
        return [];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            Column::money('revenue', 'sales'), Column::money('cost_of_goods', 'sales'), Column::money('late_costs', 'sales'),
            Column::money('stock_losses', 'corrections'), Column::money('other_expenses', 'expenses'), Column::money('net_profit'),
            Column::percent('net_margin', 'net_profit', 'revenue'),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $months = array_map(fn (array $month) => ['date' => "{$month['month']}-01", ...Arr::only($month, self::AMOUNTS)], $this->profit->overview($criteria->from, $criteria->to)['months']);
        $columns = implode(', ', array_map(fn (string $name) => "{$name} numeric(24, 6)", self::AMOUNTS));

        return DB::query()->fromRaw("jsonb_to_recordset(?::jsonb) as months(date date, {$columns})", [json_encode($months)]);
    }
}
