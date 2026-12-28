import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { WORKSPACE_STATUSES } from '../../shared/types';
import { WORKSPACE_BADGES } from './adminLabels';
import { useAdminPage, useAdminPlans } from './adminQueries';
import { FilterSelect } from '../../shared/components/Filters';

export function AdminWorkspaces() {
  const { t, formatDate, formatNumber } = useI18n();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), status: get('status'), plan: get('plan') };
  const query = useAdminPage('workspaces', { ...filters, page });
  const plans = useAdminPlans();
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('admin.workspaces');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.workspaces')} />
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('admin.searchWorkspaces')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={WORKSPACE_STATUSES.map((value) => ({
            value,
            label: t(`admin.workspaceStatus.${value}`),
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
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head">{t('admin.plan')}</th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('admin.members')}
                      </th>
                      <th className="table-head hidden lg:table-cell">{t('admin.createdAt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((workspace) => {
                      const status = (
                        <span className={WORKSPACE_BADGES[workspace.status]}>
                          {t(`admin.workspaceStatus.${workspace.status}`)}
                        </span>
                      );
                      return (
                        <tr key={workspace.id} className="table-row last:border-0">
                          <td className="table-data">
                            <Link
                              to={`/admin/workspaces/${workspace.id}`}
                              className="break-words font-medium hover:underline"
                            >
                              {workspace.name}
                            </Link>
                            <bdi className="block break-all text-neutral-500 dark:text-neutral-400">
                              {workspace.owner?.email}
                            </bdi>
                            <span className="mt-1.5 block md:hidden">{status}</span>
                          </td>
                          <td className="table-data hidden md:table-cell">{status}</td>
                          <td className="table-data">
                            {workspace.plan?.name ?? t('admin.noPlan')}
                            {workspace.subscription_status && (
                              <span className="block text-neutral-500 dark:text-neutral-400">
                                {t(`admin.subscriptionStatus.${workspace.subscription_status}`)}
                              </span>
                            )}
                          </td>
                          <td className="table-data hidden text-end tabular-nums lg:table-cell">
                            {formatNumber(workspace.members_count)}
                          </td>
                          <td className="table-data hidden lg:table-cell">
                            {formatDate(workspace.created_at, { dateStyle: 'medium' })}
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
    </div>
  );
}
