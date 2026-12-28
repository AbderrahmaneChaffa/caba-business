import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { adminMarketApi } from '../../../services/api';
import { CheckboxField } from '../../../shared/components/CheckboxField';
import { EmptyState } from '../../../shared/components/EmptyState';
import { FilterCombobox, FilterSelect } from '../../../shared/components/Filters';
import { Pagination } from '../../../shared/components/Pagination';
import { QueryView } from '../../../shared/components/QueryView';
import { SearchField } from '../../../shared/components/SearchField';
import { Thumbnail } from '../../../shared/components/Thumbnail';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useListParams } from '../../../shared/hooks/useListParams';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { ListingBadge } from '../../store/StoreBadges';
import { useMarketItem, useMarketPage } from '../adminQueries';
import { StoreFilter } from './StoreFilter';

const STATUSES = ['pending', 'published', 'paused', 'rejected', 'removed'] as const;

export function Listings() {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const { category } = useMarketNames();
  const { get, set, page } = useListParams();
  const store = get('store');
  const reported = get('reported');
  const filters = { search: get('search'), status: get('status'), category_id: get('category') };
  const query = useMarketPage('listings', { ...filters, store_id: store, reported, page });
  const categories = useMarketItem(['categories'], adminMarketApi.categories);
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          label={t('adminMarket.searchListings')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={STATUSES.map((value) => ({ value, label: t(`listing.status.${value}`) }))}
          onChange={(status) => set({ status })}
        />
        <FilterCombobox
          label={t('market.category')}
          all={t('adminMarket.allCategories')}
          value={filters.category_id}
          options={(categories.data ?? []).map((item) => ({
            value: item.id,
            label: category(item),
            keywords: Object.values(item.name).join(' '),
          }))}
          onChange={(value) => set({ category: value })}
        />
        <CheckboxField
          label={t('adminMarket.onlyReported')}
          checked={reported === '1'}
          onChange={(event) => set({ reported: event.target.checked ? '1' : undefined })}
        />
        {store && <StoreFilter id={store} onClear={() => set({ store: undefined })} />}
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
                      <th className="table-head">{t('adminMarket.listing')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head hidden lg:table-cell">{t('market.category')}</th>
                      <th className="table-head hidden text-end sm:table-cell">
                        {t('adminMarket.price')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((listing) => {
                      const badges = (
                        <span className="flex flex-wrap items-center gap-1.5">
                          <ListingBadge status={listing.status} />
                          {listing.open_reports_count > 0 && (
                            <span className="badge-warning">
                              {t('adminMarket.reported', { count: listing.open_reports_count })}
                            </span>
                          )}
                        </span>
                      );
                      return (
                        <tr key={listing.id} className="table-row last:border-0">
                          <td className="table-data">
                            <div className="flex items-center gap-3">
                              <Thumbnail picture={listing.image} />
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/market/listings/${listing.id}`}
                                  className="break-words font-medium hover:underline"
                                >
                                  <bdi>{listing.title}</bdi>
                                </Link>
                                <p className="break-words text-neutral-500 dark:text-neutral-400">
                                  <bdi>{listing.store.name}</bdi>
                                </p>
                                <div className="mt-1.5 md:hidden">{badges}</div>
                              </div>
                            </div>
                          </td>
                          <td className="table-data hidden md:table-cell">{badges}</td>
                          <td className="table-data hidden lg:table-cell">
                            {listing.category && category(listing.category)}
                          </td>
                          <td className="table-data hidden whitespace-nowrap text-end tabular-nums sm:table-cell">
                            {amount(listing.price)}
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
