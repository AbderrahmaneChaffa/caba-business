import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { FilterCombobox, FilterSelect } from '../../../shared/components/Filters';
import { Pagination } from '../../../shared/components/Pagination';
import { QueryView } from '../../../shared/components/QueryView';
import { SearchField } from '../../../shared/components/SearchField';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useListParams } from '../../../shared/hooks/useListParams';
import { useMarketNames } from '../../../shared/hooks/useMarketInfo';
import { ORDER_BADGES, useOrderStatus } from '../../../shared/hooks/useOrderText';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { AdminOrder, OrderStatus } from '../../../shared/types';
import { useMarketPage } from '../adminQueries';
import { StoreFilter } from './StoreFilter';

const STATUSES = Object.keys(ORDER_BADGES) as OrderStatus[];

/** Commandes de toutes les boutiques : où elles en sont, jamais qui achète quoi. */
export function Orders() {
  const { t } = useI18n();
  const names = useMarketNames();
  const { get, set, page } = useListParams();
  const store = get('store');
  const filters = { search: get('search'), status: get('status'), wilaya: get('wilaya') };
  const query = useMarketPage('orders', { ...filters, store_id: store, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
        {t('adminMarket.ordersPrivacy')}
      </p>
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('adminMarket.searchOrders')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={STATUSES.map((value) => ({ value, label: t(`order.status.${value}`) }))}
          onChange={(status) => set({ status })}
        />
        <FilterCombobox
          label={t('checkout.wilaya')}
          all={t('adminMarket.allWilayas')}
          value={filters.wilaya}
          options={names.wilayaOptions}
          onChange={(wilaya) => set({ wilaya })}
        />
        {store && <StoreFilter id={store} onClear={() => set({ store: undefined })} />}
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t('common.noResult')} />
          ) : (
            <>
              <ul
                aria-label={t('adminMarket.tab.orders')}
                className="card divide-y divide-neutral-200 dark:divide-neutral-800"
              >
                {data.map((order) => (
                  <Row key={order.id} order={order} />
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

function Row({ order }: { order: AdminOrder }) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const names = useMarketNames();
  const status = useOrderStatus();
  const place =
    order.fulfilment === 'pickup' ? t('order.fulfilment.pickup') : names.wilaya(order.wilaya);

  return (
    <li className="flex items-start justify-between gap-4 p-4 text-sm sm:px-5">
      <div className="min-w-0">
        <p className="font-medium">
          <bdi>{order.number}</bdi>
        </p>
        <p className="break-words">
          <Link
            to={`/admin/market/stores/${order.store.id}`}
            className="rounded underline underline-offset-2"
          >
            <bdi>{order.store.name}</bdi>
          </Link>
        </p>
        <p className="text-neutral-600 dark:text-neutral-400">
          {[formatDate(order.created_at, { dateStyle: 'medium', timeStyle: 'short' }), place]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="font-medium tabular-nums">{amount(order.total)}</span>
        <span className={ORDER_BADGES[order.status]}>{status(order.status, order.fulfilment)}</span>
        {order.open_claim_id && (
          <Link
            to={`/admin/market/cases/${order.open_claim_id}`}
            className="rounded py-1 underline underline-offset-2"
          >
            {t('adminMarket.seeClaim')}
          </Link>
        )}
      </div>
    </li>
  );
}
