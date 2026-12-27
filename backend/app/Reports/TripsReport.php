<?php

namespace App\Reports;

use App\Models\Role;
use App\Services\PriceAdvisor;
use App\Services\ProfitReport;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Voyages compares : tout ce qu'ils ont coute, tout ce qu'ils ont rapporte a ce jour. */
class TripsReport extends Report
{
    public const SECTION = 'result';
    public const HAS_PERIOD = false;

    public function __construct(Role $role, private readonly ProfitReport $profit, private readonly PriceAdvisor $prices)
    {
        parent::__construct($role);
    }

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('manage_profitability') && $role->hasPermissionTo('manage_landed_costs');
    }

    public function chart(Criteria $criteria): array
    {
        return ['total_cost', 'revenue'];
    }

    protected function details(Criteria $criteria): array
    {
        return [Column::text('trip'), Column::text('status'), Column::detail('date', 'date')];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            Column::money('purchase_costs', 'purchases'), Column::money('expenses', 'expenses'), Column::money('total_cost'), Column::money('revenue', 'sales'),
            Column::money('net_result'), Column::percent('recovered', 'revenue', 'total_cost'),
        ];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return DB::query()->fromSub($this->profit->trips($this->prices)->toBase(), 'trips')
            ->selectRaw("id as operation_id, 'trip' as record_type, id as record_id, departure_date as date, name as trip, {$this->text('trip_status.')} || status as status")
            ->selectRaw('purchase_costs, direct_expenses + shared_expenses as expenses, total_cost, revenue, net_result');
    }
}
