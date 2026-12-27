import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { SUBSCRIPTION_STATUSES, type AdminSubscription } from '../../shared/types';
import { SUBSCRIPTION_BADGES } from './adminLabels';
import { useAdminPage, useAdminPlans } from './adminQueries';
import { FilterSelect } from './FilterSelect';
import { SubscriptionModal } from './SubscriptionModal';

export function AdminSubscriptions() {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), status: get('status'), plan: get('plan') };
  const query = useAdminPage('subscriptions', { ...filters, page });
  const plans = useAdminPlans();
  const [editing, setEditing] = useState<AdminSubscription | null>(null);
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('admin.subscriptions');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.subscriptions')} subtitle={t('admin.paymentsLater')} />
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('admin.searchSubscriptions')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={SUBSCRIPTION_STATUSES.map((value) => ({
            value,
            label: t(`admin.subscriptionStatus.${value}`),
          }))}
          onChange={(status) => set({ status })}
        />
        <FilterSelect
          label={t('admin.plan')}
          all={t('admin.allPlans')}
          value={filters.plan}
          options={(plans.data ?? []).map(({ slug, name }) => ({ value: slug, label: name }))}
          onChange={(plan) => set({ plan })}
        />
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('admin.workspace')}</th>
                      <th className="table-head hidden md:table-cell">{t('admin.plan')}</th>
                      <th className="table-head hidden lg:table-cell">{t('admin.endsAt')}</th>
                      <th className="table-head hidden text-end sm:table-cell">
                        {t('admin.price')}
                      </th>
                      <th className="table-head">
                        <span className="sr-only">{t('common.edit')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((item) => {
                      const status = (
                        <span className={SUBSCRIPTION_BADGES[item.status]}>
                          {t(`admin.subscriptionStatus.${item.status}`)}
                        </span>
                      );
                      return (
                        <tr key={item.id} className="table-row last:border-0">
                          <td className="table-data">
                            <Link
                              to={`/admin/workspaces/${item.workspace.id}`}
                              className="break-words font-medium hover:underline"
                            >
                              {item.workspace.name}
                            </Link>
                            <span className="block text-neutral-500 dark:text-neutral-400">
                              {item.workspace.owner}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-2 md:hidden">
                              {item.plan.name} {status}
                            </span>
                          </td>
                          <td className="table-data hidden md:table-cell">
                            <span className="me-2">{item.plan.name}</span>
                            {status}
                          </td>
                          <td className="table-data hidden lg:table-cell">
                            {item.ends_at && formatDate(item.ends_at, { dateStyle: 'medium' })}
                          </td>
                          <td className="table-data hidden text-end tabular-nums sm:table-cell">
                            <bdi className="whitespace-nowrap">
                              {amount(item.amount, item.currency)}
                            </bdi>
                            <span className="block text-neutral-500 dark:text-neutral-400">
                              {t(`admin.cycle.${item.billing_cycle}`)}
                            </span>
                          </td>
                          <td className="table-data text-end">
                            <Button variant="outline" onClick={() => setEditing(item)}>
                              {t('common.edit')}
                              <span className="sr-only">{item.workspace.name}</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
      {editing && <SubscriptionModal subscription={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
