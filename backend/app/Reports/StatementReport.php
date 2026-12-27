<?php

namespace App\Reports;

use App\Models\Role;
use App\Models\Sale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Releve de compte d'un client : ce qu'il a pris, paye et rendu, et le solde apres chaque operation. */
class StatementReport extends Report
{
    public const SECTION = 'situation';
    public const REQUIRES = 'customer';

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_sales') || $role->hasPermissionTo('manage_customers');
    }

    public static function filters(): array
    {
        return ['customer'];
    }

    public function chart(Criteria $criteria): array
    {
        return [];
    }

    protected function details(Criteria $criteria): array
    {
        return [Column::detail('date', 'date'), Column::text('kind'), Column::text('code')];
    }

    protected function measures(Criteria $criteria): array
    {
        return [
            Column::money('debit'), Column::money('credit'),
            Column::custom('balance', 'money', "(sum(sum(debit) - sum(credit)) over (order by {$this->order($criteria)}))::numeric(24, 6)", 'sum(debit - credit)::numeric(24, 6)'),
        ];
    }

    protected function keys(Criteria $criteria): array
    {
        return [...parent::keys($criteria), 'position'];
    }

    /** Toujours du plus ancien au plus recent : le solde se lit de haut en bas. */
    protected function order(Criteria $criteria): string
    {
        return 'date asc, position asc, operation_id';
    }

    protected function lines(Criteria $criteria): Builder
    {
        $all = $this->movements();

        return DB::query()->fromSub(clone $all, 'movements')->whereBetween('date', [$criteria->from, $criteria->to])
            // Ce qui precede la periode tient en une ligne
            ->unionAll(DB::query()->fromSub($all, 'earlier')->where('date', '<', $criteria->from)->groupBy('customer_id')->havingRaw('sum(debit - credit) <> 0')
                ->selectRaw("customer_id, null::uuid, 'sale', null::uuid, ?::date, 0, {$this->text('kind.opening')}, null", [$criteria->from])
                ->selectRaw('greatest(sum(debit - credit), 0), greatest(sum(credit - debit), 0)'));
    }

    private function movements(): Builder
    {
        $kind = $this->text('kind.');
        $sales = fn () => $this->own('sales')->whereNull('sales.deleted_at')->whereIn('sales.status', Sale::COMMITTED)->whereNotNull('sales.customer_id');

        return $sales()->selectRaw("sales.customer_id, sales.id as operation_id, 'sale' as record_type, sales.id as record_id, sales.sale_date as date, 1 as position, {$kind} || 'sale' as kind, sales.code, sales.total_amount as debit, 0::numeric as credit")
            ->unionAll($sales()->join('sale_returns as returns', 'returns.sale_id', '=', 'sales.id')->whereNull('returns.cancelled_at')
                ->selectRaw("sales.customer_id, returns.id, 'sale', sales.id, returns.return_date, 2, {$kind} || 'return', returns.code, 0, returns.amount"))
            ->unionAll($sales()->join('sale_payments as payments', 'payments.sale_id', '=', 'sales.id')->whereNull('payments.cancelled_at')
                ->selectRaw("sales.customer_id, payments.id, 'sale', sales.id, payments.payment_date, 3, {$kind} || case payments.type when 'payment' then 'payment' else 'refund' end, sales.code")
                ->selectRaw("case payments.type when 'payment' then 0 else payments.amount end, case payments.type when 'payment' then payments.amount else 0 end"));
    }
}
