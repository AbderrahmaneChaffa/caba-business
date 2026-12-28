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
import { usePage, useSupplierOptions, useTripOptions } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PAYMENT_STATUSES, PURCHASE_STATUSES } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { PurchaseBadges } from './PurchaseBadges';

export function Purchases() {
  const { t } = useI18n();
  const can = usePermissions();
  const { amount, day } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    status: get('status'),
    payment_status: get('payment_status'),
    supplier_id: get('supplier_id'),
    trip_id: get('trip_id'),
  };
  const query = usePage('purchases', { ...filters, page });
  const suppliers = useSupplierOptions();
  const trips = useTripOptions();
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.purchases');

  const add = can('create_purchases') && (
    <Button asChild>
      <Link to="/purchases/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('purchase.new')}
      </Link>
    </Button>
  );

  const selects = [
    {
      name: 'status',
      label: t('common.status'),
      all: t('common.allStatuses'),
      options: [...PURCHASE_STATUSES, 'late' as const].map((value) => ({
        value,
        label: t(`purchase.status.${value}`),
      })),
    },
    {
      name: 'payment_status',
      label: t('purchase.payments'),
      all: t('purchase.allPayments'),
      options: PAYMENT_STATUSES.map((value) => ({ value, label: t(`purchase.payment.${value}`) })),
    },
    {
      name: 'supplier_id',
      label: t('purchase.supplier'),
      all: t('purchase.allSuppliers'),
      options: (suppliers.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
    },
    {
      name: 'trip_id',
      label: t('trip.trip'),
      all: t('exchange.allTrips'),
      options: (trips.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
    },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.purchases')} subtitle={t('purchase.subtitle')} actions={add} />
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('purchase.search')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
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
      </div>

      <QueryView query={query}>
        {({ items, meta, totals }) =>
          items.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('purchase.empty')} action={add}>
                {t('purchase.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              {totals && (
                <dl className="flex flex-wrap gap-x-10 gap-y-3">
                  {[
                    { label: t('purchase.committed'), value: totals.total_amount_dzd ?? '0' },
                    { label: t('purchase.toPay'), value: totals.balance_due_dzd ?? '0' },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
                      <dd className="text-xl font-semibold tabular-nums">
                        <bdi>{amount(value)}</bdi>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('purchase.purchase')}</th>
                      <th className="table-head hidden lg:table-cell">{t('trip.trip')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head text-end">{t('purchase.total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((purchase) => (
                      <tr key={purchase.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/purchases/${purchase.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {purchase.supplier.name}
                          </Link>
                          <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                            <bdi>{purchase.code}</bdi> · {day(purchase.order_date)}
                          </span>
                          <span className="mt-1.5 block md:hidden">
                            <PurchaseBadges purchase={purchase} />
                          </span>
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          {purchase.trip?.name ?? '—'}
                        </td>
                        <td className="table-data hidden md:table-cell">
                          <PurchaseBadges purchase={purchase} />
                        </td>
                        <td className="table-data text-end tabular-nums">
                          <bdi className="whitespace-nowrap font-medium">
                            {amount(purchase.total_amount, purchase.currency.code)}
                          </bdi>
                          {!purchase.currency.is_base && (
                            <bdi className="block whitespace-nowrap text-neutral-500 dark:text-neutral-400">
                              {amount(purchase.total_amount_dzd)}
                            </bdi>
                          )}
                          {purchase.payment_status === 'partial' &&
                            !isZero(purchase.balance_due) && (
                              <span className="block text-neutral-500 dark:text-neutral-400">
                                {t('purchase.remaining')}{' '}
                                <bdi className="whitespace-nowrap">
                                  {amount(purchase.balance_due, purchase.currency.code)}
                                </bdi>
                              </span>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
