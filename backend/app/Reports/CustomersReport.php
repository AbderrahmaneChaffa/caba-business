<?php

namespace App\Reports;

use App\Models\Customer;
use App\Models\Role;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Fichier des clients. */
class CustomersReport extends Report
{
    public const SECTION = 'directory';
    public const HAS_PERIOD = false;

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_sales') || $role->hasPermissionTo('manage_customers');
    }

    public function chart(Criteria $criteria): array
    {
        return [];
    }

    protected function details(Criteria $criteria): array
    {
        return [Column::text('name'), Column::text('code'), Column::text('phone'), Column::text('email'), Column::text('address'), Column::text('city'), Column::text('tax_id')];
    }

    protected function measures(Criteria $criteria): array
    {
        return [Column::money('sales_total'), Column::money('balance')];
    }

    protected function lines(Criteria $criteria): Builder
    {
        return DB::query()->fromSub(Customer::withBalance()->toBase(), 'customers')
            ->selectRaw("id as operation_id, 'customer' as record_type, id as record_id, name, code, phone, email, address, city, tax_id, sales_total, balance");
    }
}
