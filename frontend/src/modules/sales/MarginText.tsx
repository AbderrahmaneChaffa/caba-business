import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Margin } from '../../shared/types';
import { isNegative } from '../../shared/utils/decimal';

/** « Bénéfice : 10 200 DA · 31,9 % du prix de vente », ou la perte. */
export function MarginText({ margin, note }: { margin: Margin; note?: string | false }) {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  const { gross_profit: profit, margin_percentage: share } = margin;
  const isLoss = isNegative(profit);
  return (
    <p
      className={
        isLoss
          ? 'font-medium text-loss-700 dark:text-loss-400'
          : 'text-profit-700 dark:text-profit-400'
      }
    >
      {t(isLoss ? 'sale.loss' : 'sale.gain', { amount: amount(profit) })}
      {share !== null && !isLoss && (
        <>
          {' · '}
          {t('sale.gainShare', {
            number: formatNumber(Number(share), { maximumFractionDigits: 1 }),
          })}
        </>
      )}
      {note && ` (${note})`}
    </p>
  );
}
