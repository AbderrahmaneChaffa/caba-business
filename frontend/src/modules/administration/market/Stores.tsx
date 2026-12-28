import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { FilterSelect } from '../../../shared/components/Filters';
import { Pagination } from '../../../shared/components/Pagination';
import { QueryView } from '../../../shared/components/QueryView';
import { SearchField } from '../../../shared/components/SearchField';
import { Thumbnail } from '../../../shared/components/Thumbnail';
import { useListParams } from '../../../shared/hooks/useListParams';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { StoreBadge } from '../../store/StoreBadges';
import { useMarketPage } from '../adminQueries';

/** Une boutique jamais envoyée reste chez son commerçant : « brouillon » veut dire ici « renvoyée à corriger ». */
const STATUSES = ['pending', 'active', 'closed', 'suspended', 'draft'] as const;

export function Stores() {
  const { t, formatDate, formatNumber } = useI18n();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), status: get('status') };
  const query = useMarketPage('stores', { ...filters, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('adminMarket.searchStores')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={STATUSES.map((value) => ({ value, label: t(`store.status.${value}`) }))}
          onChange={(status) => set({ status })}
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
                      <th className="table-head">{t('adminMarket.store')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('adminMarket.live')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((store) => {
                      const badges = (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <StoreBadge status={store.status} />
                          {store.open_cases_count > 0 && (
                            <span className="badge-warning">
                              {t('adminMarket.openCases', { count: store.open_cases_count })}
                            </span>
                          )}
                        </span>
                      );
                      return (
                        <tr key={store.id} className="table-row last:border-0">
                          <td className="table-data">
                            <div className="flex items-center gap-3">
                              <Thumbnail picture={store.logo} className="h-10 w-10" />
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/market/stores/${store.id}`}
                                  className="break-words font-medium hover:underline"
                                >
                                  <bdi>{store.name}</bdi>
                                </Link>
                                <p className="break-words text-neutral-500 dark:text-neutral-400">
                                  <bdi>{store.workspace?.name}</bdi>
                                </p>
                                {store.status === 'pending' && store.submitted_at && (
                                  <p className="text-neutral-600 dark:text-neutral-400">
                                    {t('adminMarket.submitted', {
                                      date: formatDate(store.submitted_at, {
                                        dateStyle: 'medium',
                                      }),
                                    })}
                                  </p>
                                )}
                                <div className="mt-1.5 md:hidden">{badges}</div>
                              </div>
                            </div>
                          </td>
                          <td className="table-data hidden md:table-cell">{badges}</td>
                          <td className="table-data hidden text-end tabular-nums lg:table-cell">
                            {formatNumber(store.live_count)}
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
