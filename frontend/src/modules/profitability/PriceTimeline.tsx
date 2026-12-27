import { DetailSection } from '../../shared/components/Details';
import { Dotted } from '../../shared/components/Dotted';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { PriceAdvice } from '../../shared/types';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Prix décidés dans le temps, avec le coût connu ce jour-là. */
export function PriceTimeline({ history }: { history: PriceAdvice['history'] }) {
  const { t, formatDate } = useI18n();
  const { unitAmount } = useAmounts();
  const on = (moment: string) => formatDate(moment, { dateStyle: 'medium' });

  return (
    <DetailSection id="price-history" title={t('price.history')}>
      {history.length === 0 ? (
        <p className={muted}>{t('price.noHistory')}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {history.map((price) => (
            <li key={price.id} className="flex items-start justify-between gap-4 py-3">
              <span className="min-w-0">
                <bdi className="font-medium tabular-nums">
                  {unitAmount(price.price)} / {price.unit.symbol}
                </bdi>
                <span className={`block ${muted}`}>
                  <Dotted
                    parts={[
                      on(price.created_at),
                      price.created_by,
                      price.unit_cost_dzd !== null &&
                        t('price.historyCost', { amount: unitAmount(price.unit_cost_dzd) }),
                    ]}
                  />
                </span>
              </span>
              {price.ended_at === null ? (
                <span className="badge-success shrink-0">{t('price.current')}</span>
              ) : (
                <span className={`shrink-0 ${muted}`}>
                  {t('price.until', { date: on(price.ended_at) })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </DetailSection>
  );
}
