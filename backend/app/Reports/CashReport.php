<?php

namespace App\Reports;

use App\Models\Role;
use Illuminate\Database\Query\Builder;

/** Argent recu et verse, a la date des paiements. Une depense est consideree payee a sa date. */
class CashReport extends Report
{
    public const SECTION = 'result';
    public const GROUPS = ['month', 'kind', 'method'];

    public static function isFor(Role $role): bool
    {
        return $role->hasPermissionTo('view_financial_reports');
    }

    public function chart(Criteria $criteria): array
    {
        return ['received', 'paid'];
    }

    protected function details(Criteria $criteria): array
    {
        return [
            Column::detail('date', 'date'), Column::text('kind'), Column::text('code'), Column::text('party'), Column::text('method'), Column::text('reference'),
        ];
    }

    protected function measures(Criteria $criteria): array
    {
        return [Column::money('received'), Column::money('paid'), Column::difference('net', 'received - paid')];
    }

    protected function lines(Criteria $criteria): Builder
    {
        $period = [$criteria->from, $criteria->to];
        $method = $this->shared('payment_methods', 'payment_method', 'name');
        $kind = $this->text('kind.');

        $customers = $this->own('sale_payments', 'payments')->whereNull('payments.cancelled_at')->whereBetween('payments.payment_date', $period)
            ->join('sales', 'sales.id', '=', 'payments.sale_id')->leftJoin('customers', 'customers.id', '=', 'sales.customer_id')
            ->leftJoin('payment_methods', 'payment_methods.id', '=', 'payments.payment_method_id')
            ->selectRaw("payments.id as operation_id, 'sale' as record_type, sales.id as record_id, payments.payment_date as date")
            ->selectRaw("case payments.type when 'payment' then 'collected' else 'refunded' end as kind_id, {$kind} || case payments.type when 'payment' then 'collected' else 'refunded' end as kind")
            ->selectRaw("sales.code, customers.name as party, payments.payment_method_id as method_id, {$method} as method, payments.reference")
            ->selectRaw("case payments.type when 'payment' then payments.amount_dzd else 0 end as received, case payments.type when 'payment' then 0 else payments.amount_dzd end as paid");
        $suppliers = $this->own('purchase_payments', 'payments')->whereNull('payments.cancelled_at')->whereBetween('payments.payment_date', $period)
            ->join('purchases', 'purchases.id', '=', 'payments.purchase_id')->leftJoin('suppliers', 'suppliers.id', '=', 'purchases.supplier_id')
            ->leftJoin('payment_methods', 'payment_methods.id', '=', 'payments.payment_method_id')
            ->selectRaw("payments.id, 'purchase', purchases.id, payments.payment_date, 'paid_purchase', {$kind} || 'paid_purchase'")
            ->selectRaw("purchases.code, suppliers.name, payments.payment_method_id, {$method}, payments.reference, 0, payments.amount_dzd");
        $expenses = $this->own('expenses')->whereNull('expenses.deleted_at')->where('expenses.status', 'approved')->whereBetween('expenses.expense_date', $period)
            ->selectRaw("expenses.id, 'expense', expenses.id, expenses.expense_date, 'paid_expense', {$kind} || 'paid_expense'")
            ->selectRaw('expenses.code, expenses.vendor, null::uuid, null, expenses.vendor_invoice_number, 0, expenses.amount_dzd');

        return $customers->unionAll($suppliers)->unionAll($expenses);
    }
}
