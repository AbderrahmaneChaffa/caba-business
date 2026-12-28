import { Link, Navigate, useLocation } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PlacedOrder } from '../../shared/types';
import { useMarketTitle } from './useMarket';

export interface PlacedState {
  orders: PlacedOrder[];
  email: string | null;
}

/** Confirmation. Elle se relit en rechargeant l'onglet ; ensuite, le numéro et le téléphone suffisent. */
export function PlacedPage() {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const state = useLocation().state as PlacedState | null;
  const count = state?.orders.length ?? 0;
  const title = t('placed.title', { count: Math.max(count, 1) });
  useMarketTitle(title);
  if (!state) return <Navigate to="/market/orders" replace />;

  return (
    <div className="mx-auto max-w-2xl space-y-8 py-4">
      <div>
        <CircleCheck
          className="h-12 w-12 text-profit-600 dark:text-profit-400"
          aria-hidden="true"
        />
        <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl rtl:tracking-normal">
          {title}
        </h1>
        <p className="mt-3 text-neutral-700 dark:text-neutral-300">{t('placed.text')}</p>
      </div>
      <ul className="space-y-4">
        {state.orders.map(({ number, key, store, total, fulfilment }) => (
          <li
            key={number}
            className="flex flex-wrap items-end justify-between gap-4 rounded-xl border p-5 dark:border-neutral-800"
          >
            <div className="min-w-0">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('track.number')}</p>
              <p className="select-all text-2xl font-bold tabular-nums tracking-wide">
                <bdi dir="ltr">{number}</bdi>
              </p>
              <p className="mt-1 text-sm">
                <bdi>{store}</bdi> · {t(`order.fulfilment.${fulfilment}`)} ·{' '}
                <strong className="whitespace-nowrap">{amount(total)}</strong>
              </p>
            </div>
            <Button asChild variant="market">
              <Link to={`/market/orders/${number}#${key}`}>{t('placed.track')}</Link>
            </Button>
          </li>
        ))}
      </ul>
      <div className="space-y-2 text-neutral-700 dark:text-neutral-300">
        <p>{t('placed.keep')}</p>
        {state.email && <p>{t('placed.emailed', { email: state.email })}</p>}
      </div>
      <Button asChild variant="outline">
        <Link to="/market">{t('cart.continue')}</Link>
      </Button>
    </div>
  );
}
