import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePriceAdvice } from '../../shared/hooks/useProfitability';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { divide, isNegative, isZero, multiply, subtract } from '../../shared/utils/decimal';

/** Coût de revient et marge, pour les seuls rôles qui les voient. Rien de ceci ne part vers la boutique. */
export function ListingCost({
  productId,
  content,
  price,
}: {
  productId: string;
  /** Pièces contenues dans l'unité vendue. */
  content: string;
  price: string | null;
}) {
  const { t } = useI18n();
  const { amount, rate } = useAmounts();
  const { data } = usePriceAdvice(productId, '');
  if (!data) return null;
  if (data.unit_cost_dzd === null)
    return (
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('listing.costUnknown')}</p>
    );

  const cost = multiply(data.unit_cost_dzd, content);
  const profit = price === null || isZero(price) ? null : subtract(price, cost);
  return (
    <div className="rounded-lg border bg-neutral-50 px-4 py-3 text-sm dark:bg-neutral-900">
      <p>
        {t('listing.cost')} <bdi className="font-medium tabular-nums">{amount(cost)}</bdi>
        {profit !== null && price !== null && (
          <>
            {' · '}
            {t('listing.margin')}{' '}
            <bdi
              className={
                isNegative(profit)
                  ? 'font-medium tabular-nums text-loss-700 dark:text-loss-400'
                  : 'font-medium tabular-nums'
              }
            >
              {amount(profit)} ({rate(divide(multiply(profit, '100'), price, 2))} %)
            </bdi>
          </>
        )}
      </p>
      <p className="mt-1 text-neutral-600 dark:text-neutral-400">{t('listing.costPrivate')}</p>
    </div>
  );
}
