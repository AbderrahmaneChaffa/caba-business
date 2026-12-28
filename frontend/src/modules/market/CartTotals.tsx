import { clsx } from 'clsx';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Cart } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';

/** Articles, livraison et total, calculés par l'API. Grisés pendant qu'elle les refait. */
export function CartTotals({ cart, isStale }: { cart: Cart; isStale: boolean }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const isFeeKnown = cart.stores.every(({ delivery_fee }) => delivery_fee !== null);

  return (
    <dl
      aria-live="polite"
      aria-busy={isStale}
      className={clsx('space-y-2 tabular-nums transition-opacity', isStale && 'opacity-50')}
    >
      <div className="flex justify-between gap-4">
        <dt className="text-neutral-600 dark:text-neutral-400">{t('order.items')}</dt>
        <dd className="whitespace-nowrap">{amount(cart.subtotal)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-neutral-600 dark:text-neutral-400">{t('order.deliveryFee')}</dt>
        <dd className="whitespace-nowrap">
          {!isFeeKnown
            ? '—'
            : isZero(cart.delivery_fee)
              ? t('order.free')
              : amount(cart.delivery_fee)}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-4 border-t pt-3 dark:border-neutral-800">
        <dt className="font-semibold">{t('order.total')}</dt>
        <dd className="whitespace-nowrap text-xl font-bold">{amount(cart.total)}</dd>
      </div>
    </dl>
  );
}
