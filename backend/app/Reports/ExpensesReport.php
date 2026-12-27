<?php

namespace App\Reports;

use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Depenses approuvees : la part portee par les produits, et celle que l'entreprise supporte en plus. */
class ExpensesReport extends Report
{
    public const GROUPS = ['expense_category', 'month', 'trip'];

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_expenses');
    }

    public function chart(Criteria $criteria): array
    {
        return ['amount_dzd'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('code'), Column::text('expense_category'), Column::text('description'), Column::text('trip'),
            Column::detail('foreign_amount', 'number'), Column::text('currency'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [Column::money('amount_dzd'), Column::money('allocated'), Column::money('general')];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $allocated = 'coalesce((select sum(allocated_amount) from expense_allocations where expense_allocations.expense_id = expenses.id), 0)';

        return $this->own('expenses')->whereNull('expenses.deleted_at')->where('expenses.status', 'approved')
            ->whereBetween('expenses.expense_date', [$criteria->from, $criteria->to])
            ->join('expense_categories', 'expense_categories.id', '=', 'expenses.expense_category_id')
            ->join('currencies', 'currencies.id', '=', 'expenses.currency_id')->leftJoin('trips', 'trips.id', '=', 'expenses.trip_id')
            ->select([
                'expenses.id as operation_id', 'expenses.id as record_id', 'expenses.expense_date as date', 'expenses.code', 'expenses.expense_category_id',
                'expenses.trip_id', 'trips.name as trip', 'expenses.amount as foreign_amount', 'currencies.code as currency', 'expenses.amount_dzd',
            ])
            ->selectRaw("'expense' as record_type, {$this->shared('expense_categories', 'expense_category')} as expense_category")
            ->selectRaw("coalesce(nullif(expenses.description, ''), expenses.vendor) as description")
            ->selectRaw("{$allocated} as allocated, expenses.amount_dzd - {$allocated} as general");
    }
}
