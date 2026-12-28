import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Check, X } from 'lucide-react';
import { useOrderStatus } from '../../shared/hooks/useOrderText';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { OrderStatus, TrackedOrder } from '../../shared/types';

/** Étapes annoncées d'avance ; la boutique peut en ajouter (préparation), ou en sauter. */
const PATH: Record<TrackedOrder['fulfilment'], OrderStatus[]> = {
  delivery: ['confirmed', 'shipped', 'delivered'],
  pickup: ['confirmed', 'ready', 'delivered'],
};
const ORDER: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'shipped', 'delivered'];

/** Ce qui est fait, avec sa date, puis ce qui reste à venir. */
export function OrderSteps({ order }: { order: TrackedOrder }) {
  const { t, formatDate } = useI18n();
  const name = useOrderStatus();
  const position = ORDER.indexOf(order.status);
  const isStopped = position === -1;
  const next = isStopped
    ? []
    : PATH[order.fulfilment].filter((status) => ORDER.indexOf(status) > position);

  const label = ({ status, actor }: TrackedOrder['events'][number]) =>
    status !== 'cancelled' || actor === 'merchant'
      ? name(status, order.fulfilment)
      : t(actor === 'customer' ? 'track.byYou' : 'track.noAnswer');

  return (
    <ol>
      {order.events.map((event, index) => {
        const isBad = event.status === 'cancelled' || event.status === 'refused';
        const isCurrent = index === order.events.length - 1;
        return (
          <Step
            key={`${event.status} ${event.at}`}
            isLast={isCurrent && next.length === 0}
            mark={
              <span
                className={clsx(
                  'flex h-6 w-6 items-center justify-center rounded-full text-white',
                  isBad ? 'bg-loss-600' : 'bg-market-700 dark:bg-market-600'
                )}
              >
                {isBad ? (
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
            }
          >
            <p
              className={isCurrent ? 'font-semibold' : undefined}
              aria-current={isCurrent ? 'step' : undefined}
            >
              {label(event)}
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {formatDate(event.at, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </Step>
        );
      })}
      {next.map((status, index) => (
        <Step
          key={status}
          isLast={index === next.length - 1}
          mark={
            <span className="block h-6 w-6 rounded-full border-2 border-neutral-300 dark:border-neutral-600" />
          }
        >
          <p className="text-neutral-600 dark:text-neutral-400">{name(status, order.fulfilment)}</p>
        </Step>
      ))}
    </ol>
  );
}

function Step({
  mark,
  isLast,
  children,
}: {
  mark: ReactNode;
  isLast: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center">
        {mark}
        {!isLast && <span className="w-0.5 flex-1 bg-neutral-200 dark:bg-neutral-700" />}
      </div>
      <div className={isLast ? undefined : 'pb-6'}>{children}</div>
    </li>
  );
}
