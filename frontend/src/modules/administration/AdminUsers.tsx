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
import { USER_STATUSES } from '../../shared/types';
import { useAdminPage } from './adminQueries';
import { FilterSelect } from '../../shared/components/Filters';
import { UserBadges } from './UserBadges';

export function AdminUsers() {
  const { t, formatDate, formatNumber } = useI18n();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), status: get('status'), account: get('account') };
  const query = useAdminPage('users', { ...filters, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('admin.users');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.users')} />
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('admin.searchUsers')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={USER_STATUSES.map((value) => ({ value, label: t(`admin.userStatus.${value}`) }))}
          onChange={(status) => set({ status })}
        />
        <FilterSelect
          label={t('adminMarket.account')}
          all={t('adminMarket.allAccounts')}
          value={filters.account}
          options={(['merchant', 'customer'] as const).map((value) => ({
            value,
            label: t(`adminMarket.account.${value}`),
          }))}
          onChange={(account) => set({ account })}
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
                      <th className="table-head">{t('admin.user')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('admin.workspaces')}
                      </th>
                      <th className="table-head hidden sm:table-cell">{t('admin.lastLogin')}</th>
                      <th className="table-head hidden lg:table-cell">{t('admin.createdAt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((user) => (
                      <tr key={user.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/admin/users/${user.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {user.name}
                          </Link>
                          <bdi className="block break-all text-neutral-500 dark:text-neutral-400">
                            {user.email}
                          </bdi>
                          <span className="mt-1.5 block md:hidden">
                            <UserBadges user={user} />
                          </span>
                        </td>
                        <td className="table-data hidden md:table-cell">
                          <UserBadges user={user} />
                        </td>
                        <td className="table-data hidden text-end tabular-nums lg:table-cell">
                          {formatNumber(user.workspaces_count)}
                        </td>
                        <td className="table-data hidden sm:table-cell">
                          {user.last_login_at
                            ? formatDate(user.last_login_at, { dateStyle: 'medium' })
                            : t('admin.never')}
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          {formatDate(user.created_at, { dateStyle: 'medium' })}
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
