import { clsx } from 'clsx';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Availability } from '../../shared/types';

/** Prix du jour, et prix barré quand il y a une promotion. */
export function OfferPrice({
  price,
  regularPrice,
  from = false,
  large = false,
}: {
  price: string;
  regularPrice: string | null;
  from?: boolean;
  large?: boolean;
}) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
      {from && (
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('market.priceFrom')}
        </span>
      )}
      <span
        className={clsx(
          'whitespace-nowrap font-bold',
          large ? 'text-3xl' : 'text-lg',
          regularPrice && 'text-market-700 dark:text-market-400'
        )}
      >
        {amount(price)}
      </span>
      {regularPrice && (
        <s
          className={clsx(
            'whitespace-nowrap text-neutral-500 dark:text-neutral-400',
            large ? 'text-base' : 'text-sm'
          )}
        >
          <span className="sr-only">{t('market.regularPrice')} </span>
          {amount(regularPrice)}
        </s>
      )}
    </p>
  );
}

export function StockNote({
  availability,
  left,
}: {
  availability: Availability;
  left: number | null;
}) {
  const { t } = useI18n();
  if (availability === 'in_stock') return null;
  return (
    <p
      className={clsx(
        'text-sm font-medium',
        availability === 'out'
          ? 'text-neutral-600 dark:text-neutral-400'
          : 'text-loss-700 dark:text-loss-400'
      )}
    >
      {availability === 'out' ? t('market.soldOut') : t('market.onlyLeft', { count: left ?? 0 })}
    </p>
  );
}
