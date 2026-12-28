import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../shared/components/EmptyState';
import { DateRangeFilter } from '../../shared/components/Filters';
import { Money } from '../../shared/components/Money';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { Segmented } from '../../shared/components/Segmented';
import { useListParams } from '../../shared/hooks/useListParams';
import { useMarketNames } from '../../shared/hooks/useMarketInfo';
import {
  ORDER_BADGES,
  ORDER_PAYMENT_BADGES,
  useOrderStatus,
} from '../../shared/hooks/useOrderText';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { ORDER_GROUPS, type MarketOrder } from '../../shared/types';
import { useOrders } from './useOrders';

const GROUPS = [...ORDER_GROUPS, 'all'] as const;
type Group = (typeof GROUPS)[number];

/** Commandes reçues. Celles qui attendent une réponse s'ouvrent d'abord, la plus ancienne en tête. */
export function Orders() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const search = get('search');
  const from = get('from');
  const to = get('to');
  const asked = get('group');
  // Une recherche porte sur toutes les commandes : on ne sait pas où en est celle qu'on cherche
  const group: Group = GROUPS.find((value) => value === asked) ?? (search ? 'all' : 'pending');
  const query = useOrders({
    group: group === 'all' ? undefined : group,
    search,
    from,
    to,
    page,
  });
  const onSearch = useCallback((value: string) => set({ search: value, group: undefined }), [set]);
  const counts = query.data?.counts;
  const isFiltered = Boolean(search || from || to);

  return (
    <div className="space-y-6">
      <Segmented
        label={t('orders.group')}
        segments={GROUPS.map((value) => ({
          value,
          label: t(`orders.group.${value}`),
          count: value === 'done' || value === 'all' ? undefined : counts?.[value],
          isUrgent: value === 'pending' || value === 'claims' || value === 'to_collect',
        }))}
        value={group}
        onChange={(value) => set({ group: value })}
      />
      <div className="flex flex-wrap items-end gap-3">
        <SearchField label={t('orders.search')} value={search ?? ''} onSearch={onSearch} />
        <DateRangeFilter from={from} to={to} onChange={set} />
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t(isFiltered ? 'common.noResult' : `orders.empty.${group}`)}>
              {t(isFiltered ? 'common.noResultHint' : 'orders.emptyHint')}
            </EmptyState>
          ) : (
            <>
              <ul
                aria-label={t('store.tab.orders')}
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

function Row({ order }: { order: MarketOrder }) {
  const { t, formatDate } = useI18n();
  const status = useOrderStatus();
  const names = useMarketNames();
  const moment = (date: string) => formatDate(date, { dateStyle: 'medium', timeStyle: 'short' });
  const place =
    order.fulfilment === 'pickup'
      ? t('order.fulfilment.pickup')
      : [order.commune, names.wilaya(order.wilaya)].filter(Boolean).join(', ');

  return (
    <li className="relative flex flex-wrap items-start justify-between gap-x-6 gap-y-2 p-4 hover:bg-neutral-50 dark:hover:bg-neutral-900">
      <div className="min-w-0">
        <Link
          to={`/store/orders/${order.id}`}
          className="break-words font-medium after:absolute after:inset-0"
        >
          <bdi>{order.contact_name}</bdi>
        </Link>
        <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-400">
          <bdi>{order.number}</bdi> · {moment(order.created_at)}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {[t('orders.count', { count: order.items_count ?? 0 }), place]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {order.status === 'pending' && order.expires_at && (
          <p className="mt-1 text-sm font-medium text-amber-800 dark:text-amber-300">
            {t('orders.answerBefore', { date: moment(order.expires_at) })}
          </p>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className="font-medium">
          <Money value={order.total} />
        </span>
        {order.sale && order.payment_status === 'partial' && (
          <span className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('orders.balance')} : <Money value={order.sale.balance_due} ordinary />
          </span>
        )}
        <span className="flex flex-wrap justify-end gap-1.5">
          {order.has_open_claim && <span className="badge-warning">{t('orders.hasClaim')}</span>}
          <span className={ORDER_BADGES[order.status]}>
            {status(order.status, order.fulfilment)}
          </span>
          {/* En attente, rien n'est encore dû : l'état du paiement n'apprendrait rien */}
          {order.payment_status && order.status !== 'pending' && order.status !== 'refunded' && (
            <span className={ORDER_PAYMENT_BADGES[order.payment_status]}>
              {t(`order.payment.${order.payment_status}`)}
            </span>
          )}
        </span>
      </div>
    </li>
  );
}
