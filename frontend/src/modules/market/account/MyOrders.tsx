import { Link } from 'react-router-dom';
import { Button } from '../../../shared/components/Button';
import { EmptyState } from '../../../shared/components/EmptyState';
import { Pagination } from '../../../shared/components/Pagination';
import { QueryView } from '../../../shared/components/QueryView';
import { Segmented } from '../../../shared/components/Segmented';
import { Thumbnail } from '../../../shared/components/Thumbnail';
import { useAmounts } from '../../../shared/hooks/useAmounts';
import { useListParams } from '../../../shared/hooks/useListParams';
import { ORDER_BADGES, useOrderStatus } from '../../../shared/hooks/useOrderText';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import type { MyOrder } from '../../../shared/types';
import { useMyOrders } from './useAccount';

const GROUPS = ['all', 'open', 'done'] as const;

/** Commandes passées avec ce compte, dans toutes les boutiques, la plus récente en premier. */
export function MyOrders() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const group = GROUPS.find((value) => value === get('group')) ?? 'all';
  const query = useMyOrders({ group: group === 'all' ? undefined : group, page });

  return (
    <div className="space-y-6">
      <Segmented
        label={t('orders.group')}
        segments={GROUPS.map((value) => ({ value, label: t(`orders.group.${value}`) }))}
        value={group}
        onChange={(value) => set({ group: value === 'all' ? undefined : value })}
      />
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState
              title={t(group === 'all' ? 'account.noOrder' : 'common.noResult')}
              action={
                group === 'all' && (
                  <Button asChild variant="market">
                    <Link to="/market/search">{t('market.allProducts')}</Link>
                  </Button>
                )
              }
            >
              {group === 'all' && t('account.noOrderHint')}
            </EmptyState>
          ) : (
            <>
              <ul
                aria-label={t('account.orders')}
                className="divide-y rounded-xl border dark:divide-neutral-800 dark:border-neutral-800"
              >
                {data.map((order) => (
                  <Row key={order.number} order={order} />
                ))}
              </ul>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {t('account.orderElsewhere')}{' '}
        <Link to="/market/orders" className="rounded underline">
          {t('track.title')}
        </Link>
      </p>
    </div>
  );
}

function Row({ order }: { order: MyOrder }) {
  const { formatDate } = useI18n();
  const { amount } = useAmounts();
  const status = useOrderStatus();
  const others = order.items_count - order.items.length;

  return (
    <li className="relative flex items-start gap-4 p-4 first:rounded-t-xl last:rounded-b-xl hover:bg-neutral-50 dark:hover:bg-neutral-900">
      <Thumbnail picture={order.items[0]?.image ?? null} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <Link
            to={`/market/orders/${order.number}#${order.key}`}
            className="break-words font-medium after:absolute after:inset-0"
          >
            <bdi>{order.store.name}</bdi>
          </Link>
          <span className="whitespace-nowrap font-medium tabular-nums">{amount(order.total)}</span>
        </div>
        <p
          dir="auto"
          className="truncate text-sm text-neutral-700 dark:text-neutral-300 rtl:text-right"
        >
          {order.items.map(({ title }) => title).join(', ')}
          {others > 0 && ` + ${others}`}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-neutral-600 dark:text-neutral-400">
          <span className={ORDER_BADGES[order.status]}>
            {status(order.status, order.fulfilment)}
          </span>
          {formatDate(order.created_at, { dateStyle: 'medium' })}
          <bdi dir="ltr" className="whitespace-nowrap">
            {order.number}
          </bdi>
        </p>
      </div>
    </li>
  );
}
