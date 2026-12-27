import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useAll, usePage, useTripOptions } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { EXPENSE_STATUSES } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { ExpenseBadges } from './ExpenseBadges';

export function Expenses() {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, day } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    status: get('status'),
    expense_category_id: get('expense_category_id'),
    trip_id: get('trip_id'),
    purchase_id: get('purchase_id'),
    unallocated: get('unallocated'),
    from: get('from'),
    to: get('to'),
  };
  const query = usePage('expenses', { ...filters, page });
  const categories = useAll('expenseCategories');
  const trips = useTripOptions();
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.expenses');

  const add = can('create_expenses') && (
    <Button asChild>
      <Link to="/expenses/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('expense.new')}
      </Link>
    </Button>
  );

  const selects = [
    {
      name: 'status',
      label: t('common.status'),
      all: t('common.allStatuses'),
      options: EXPENSE_STATUSES.map((value) => ({ value, label: t(`expense.status.${value}`) })),
    },
    {
      name: 'expense_category_id',
      label: t('expense.category'),
      all: t('expense.allCategories'),
      options: (categories.data ?? []).map((item) => ({
        value: item.id,
        label: names.expenseCategory(item),
      })),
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
      <PageHeader title={t('module.expenses')} subtitle={t('expense.subtitle')} actions={add} />
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('expense.search')} value={filters.search ?? ''} onSearch={onSearch} />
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
        {(filters.unallocated || filters.purchase_id) && (
          <Button variant="outline" onClick={() => set({ unallocated: '', purchase_id: '' })}>
            <X className="h-4 w-4" aria-hidden="true" />
            {t(filters.unallocated ? 'expense.toAllocate' : 'expense.ofPurchase')}
            <span className="sr-only">{t('expense.clearFilter')}</span>
          </Button>
        )}
      </div>

      <QueryView query={query}>
        {({ items, meta, totals }) =>
          items.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('expense.empty')} action={add}>
                {t('expense.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {[
                  { label: t('expense.approvedTotal'), value: totals?.total_dzd, always: true },
                  {
                    label: t('expense.pendingTotal'),
                    value: totals?.pending_dzd,
                    filter: 'status',
                  },
                  {
                    label: t('expense.unallocatedTotal'),
                    value: totals?.unallocated_dzd,
                    filter: 'unallocated',
                  },
                ].map(
                  ({ label, value, always, filter }) =>
                    value !== undefined &&
                    (always || !isZero(value)) && (
                      <div key={label}>
                        <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
                        <dd className="text-xl font-semibold tabular-nums">
                          {filter ? (
                            <button
                              type="button"
                              className="rounded underline decoration-1 underline-offset-4"
                              onClick={() =>
                                set({ [filter]: filter === 'status' ? 'submitted' : '1' })
                              }
                            >
                              <bdi>{amount(value)}</bdi>
                            </button>
                          ) : (
                            <bdi>{amount(value)}</bdi>
                          )}
                        </dd>
                      </div>
                    )
                )}
              </dl>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('expense.expense')}</th>
                      <th className="table-head hidden lg:table-cell">{t('expense.linkedTo')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head text-end">{t('expense.amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((expense) => (
                      <tr key={expense.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/expenses/${expense.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {expense.vendor ?? names.expenseCategory(expense.category)}
                          </Link>
                          <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                            {expense.vendor && `${names.expenseCategory(expense.category)} · `}
                            {day(expense.expense_date)}
                          </span>
                          <span className="mt-1.5 block md:hidden">
                            <ExpenseBadges expense={expense} />
                          </span>
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          {expense.trip?.name ?? (!expense.purchase && t('expense.general'))}
                          {expense.purchase && (
                            <bdi className="block text-neutral-500 dark:text-neutral-400">
                              {expense.purchase.code}
                            </bdi>
                          )}
                        </td>
                        <td className="table-data hidden md:table-cell">
                          <ExpenseBadges expense={expense} />
                        </td>
                        <td className="table-data text-end tabular-nums">
                          <bdi className="whitespace-nowrap font-medium">
                            {amount(expense.amount, expense.currency.code)}
                          </bdi>
                          {!expense.currency.is_base && (
                            <bdi className="block whitespace-nowrap text-neutral-500 dark:text-neutral-400">
                              {amount(expense.amount_dzd)}
                            </bdi>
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
