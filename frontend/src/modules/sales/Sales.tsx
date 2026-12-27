import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePage } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useCustomerOptions } from '../../shared/hooks/useSales';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { SALE_PAYMENT_FILTERS, SALE_STATUSES } from '../../shared/types';
import { SaleTable } from './SaleTable';

export function Sales() {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    status: get('status'),
    payment_status: get('payment_status'),
    customer_id: get('customer_id'),
    from: get('from'),
    to: get('to'),
  };
  const query = usePage('sales', { ...filters, page });
  const customers = useCustomerOptions();
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.sales');

  const add = can('create_sales') && (
    <Button asChild>
      <Link to="/sales/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('sale.new')}
      </Link>
    </Button>
  );
  const selects = [
    {
      name: 'status',
      label: t('common.status'),
      all: t('common.allStatuses'),
      options: SALE_STATUSES.map((value) => ({ value, label: t(`sale.status.${value}`) })),
    },
    {
      name: 'payment_status',
      label: t('purchase.payments'),
      all: t('purchase.allPayments'),
      options: SALE_PAYMENT_FILTERS.map((value) => ({ value, label: t(`sale.payment.${value}`) })),
    },
    {
      name: 'customer_id',
      label: t('customer.customer'),
      all: t('customer.all'),
      options: (customers.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
    },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.sales')} subtitle={t('sale.subtitle')} actions={add} />
      <div className="flex flex-wrap items-end gap-3">
        <SearchField label={t('sale.search')} value={filters.search ?? ''} onSearch={onSearch} />
        {selects
          .filter(({ options }) => options.length > 0)
          .map(({ name, label, all, options }) => (
            <select
              key={name}
              aria-label={label}
              value={filters[name] ?? ''}
              onChange={(event) => set({ [name]: event.target.value })}
              className="input h-11 w-auto min-w-0 max-w-full py-0"
            >
              <option value="">{all}</option>
              {options.map(({ value, label: text }) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          ))}
        {(['from', 'to'] as const).map((name) => (
          <label key={name} className="flex items-center gap-2 text-sm">
            {t(`common.${name}`)}
            <input
              type="date"
              value={filters[name] ?? ''}
              onChange={(event) => set({ [name]: event.target.value })}
              className="input h-11 w-auto py-0"
            />
          </label>
        ))}
      </div>

      <QueryView query={query}>
        {({ items, meta, totals }) =>
          items.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('sale.empty')} action={add}>
                {t('sale.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {[
                  { label: t('sale.sold'), value: totals?.total_amount },
                  { label: t('sale.toCollect'), value: totals?.balance_due },
                  // Absent pour un rôle qui ne voit pas les coûts
                  { label: t('sale.profit'), value: totals?.gross_profit },
                ].map(
                  ({ label, value }) =>
                    value !== undefined && (
                      <div key={label}>
                        <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
                        <dd className="text-xl font-semibold tabular-nums">
                          <bdi>{amount(value)}</bdi>
                        </dd>
                      </div>
                    )
                )}
              </dl>
              <div className="card overflow-hidden">
                <SaleTable sales={items} showCustomer />
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
