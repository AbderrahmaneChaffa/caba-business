import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { FilterCombobox, FilterSelect } from '../../shared/components/Filters';
import { Money } from '../../shared/components/Money';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { SortSelect } from '../../shared/components/SortSelect';
import { Thumbnail } from '../../shared/components/Thumbnail';
import { useListParams } from '../../shared/hooks/useListParams';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { LISTING_STATUSES, type Listing } from '../../shared/types';
import { ListingBadge } from './StoreBadges';
import { useListings } from './useStore';

const SORTS = ['-created_at', 'title', '-sold_count', 'available'] as const;

/** Annonces de la boutique. */
export function Listings() {
  const { t } = useI18n();
  const names = useMarketNames();
  const { get, set, page } = useListParams();
  const search = get('search');
  const status = get('status');
  const category = get('category_id');
  const sort = get('sort');
  const query = useListings({ search, status, category_id: category, sort, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  const statuses = query.data?.meta.statuses ?? {};

  const add = (
    <Button asChild>
      <Link to="/store/listings/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('listing.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('listing.search')} value={search ?? ''} onSearch={onSearch} />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={status}
          options={LISTING_STATUSES.filter((value) => statuses[value] || value === status).map(
            (value) => ({
              value,
              label: t(`listing.status.${value}`),
              hint: String(statuses[value] ?? 0),
            })
          )}
          onChange={(value) => set({ status: value })}
        />
        <FilterCombobox
          label={t('listing.category')}
          all={t('listing.allCategories')}
          value={category}
          source={names.source}
          options={names.categoryOptions}
          onChange={(value) => set({ category_id: value })}
        />
        <SortSelect
          value={sort}
          onChange={(value) => set({ sort: value })}
          options={SORTS.map((value) => ({ value, label: t(`listing.sort.${value}`) }))}
        />
        {add}
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            search || status || category ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('listing.empty')} action={add}>
                {t('listing.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <ul
                aria-label={t('store.tab.listings')}
                className="card divide-y divide-neutral-200 dark:divide-neutral-800"
              >
                {data.map((listing) => (
                  <Row key={listing.id} listing={listing} />
                ))}
              </ul>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}

function Row({ listing }: { listing: Listing }) {
  const { t, formatNumber } = useI18n();
  const references = useReferenceNames();
  const isOut = listing.available === 0;
  return (
    <li className="relative flex items-center gap-4 p-4 hover:bg-neutral-50 dark:hover:bg-neutral-900">
      <Thumbnail picture={listing.image} />
      <div className="min-w-0 flex-1">
        <Link
          to={`/store/listings/${listing.id}`}
          className="break-words font-medium after:absolute after:inset-0"
        >
          {listing.title}
        </Link>
        <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">
          <span className={isOut ? 'font-medium text-loss-700 dark:text-loss-400' : undefined}>
            {listing.available === null
              ? t('listing.untracked')
              : t('listing.available', { count: listing.available })}
          </span>
          {listing.sold_count > 0 && ` · ${t('listing.sold', { count: listing.sold_count })}`}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5 text-end">
        <span className="font-medium">
          <Money
            value={listing.is_promoted && listing.promo_price ? listing.promo_price : listing.price}
          />
          {listing.unit_names.unit.symbol !== listing.unit_names.base.symbol && (
            <span className="block text-xs font-normal text-neutral-600 dark:text-neutral-400">
              {t('listing.per', { unit: references.unit(listing.unit_names.unit) })} (
              <bdi>
                {formatNumber(Number(listing.unit_quantity))} {listing.unit_names.base.symbol}
              </bdi>
              )
            </span>
          )}
        </span>
        <ListingBadge status={listing.status} />
      </div>
    </li>
  );
}
