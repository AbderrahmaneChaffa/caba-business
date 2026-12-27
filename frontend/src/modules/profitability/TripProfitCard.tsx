import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useTripProfit } from '../../shared/hooks/useProfitability';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { add, isZero } from '../../shared/utils/decimal';
import { Money } from '../../shared/components/Money';
import { useShares } from '../../shared/hooks/useShares';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Où en est un voyage : part du coût déjà récupérée, résultat à ce jour et résultat prévu. */
export function TripProfitCard({ tripId }: { tripId: string }) {
  const { t } = useI18n();
  const { amount, quantity } = useAmounts();
  const share = useShares();
  const query = useTripProfit(tripId);

  return (
    <DetailSection id="trip-profit" title={t('tripProfit.title')}>
      <QueryView query={query}>
        {(profit) => {
          if (isZero(profit.total_cost)) return <p className={muted}>{t('tripProfit.empty')}</p>;
          const recovered = profit.recovered_percentage ?? '0';
          const hasSales = !isZero(profit.revenue);
          const hasLeft = !isZero(profit.remaining_quantity);
          const figures = [
            {
              label: t('tripProfit.cost'),
              value: profit.total_cost,
              detail: t('tripProfit.costParts', {
                amount: amount(profit.purchase_costs),
                spent: amount(add(profit.direct_expenses, profit.shared_expenses)),
              }),
            },
            { label: t('profitability.revenue'), value: profit.revenue },
            hasSales && {
              label: t('tripProfit.gross'),
              value: profit.gross_profit,
              detail:
                profit.margin_percentage !== null &&
                profit.markup_percentage !== null &&
                t('profitability.shares', {
                  rate: share(profit.margin_percentage),
                  gap: share(profit.markup_percentage),
                }),
            },
            { label: t('tripProfit.result'), value: profit.net_result },
            hasLeft && {
              label: t('tripProfit.expected'),
              value: profit.expected_result,
              detail: t('tripProfit.leftPieces', {
                number: quantity(profit.remaining_quantity),
                amount: amount(profit.expected_revenue),
              }),
            },
          ].filter((figure) => figure !== false);

          return (
            <>
              <div className="space-y-2">
                <div
                  role="progressbar"
                  aria-label={t('tripProfit.recovered')}
                  aria-valuenow={Math.max(0, Math.min(100, Math.round(Number(recovered))))}
                  aria-valuetext={share(recovered)}
                  className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
                >
                  <div
                    className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                    style={{ width: `${Math.max(0, Math.min(100, Number(recovered)))}%` }}
                  />
                </div>
                <p className="text-sm">
                  {t('tripProfit.recoveredShare', { rate: share(recovered) })}
                </p>
              </div>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {figures.map(({ label, value, detail }) => (
                  <div key={label}>
                    <dt className={muted}>{label}</dt>
                    <dd className="text-lg font-semibold">
                      <Money value={value} />
                    </dd>
                    {detail && <dd className={muted}>{detail}</dd>}
                  </div>
                ))}
              </dl>
              <div className={`space-y-1 ${muted}`}>
                <p>{t('tripProfit.resultHint')}</p>
                {hasLeft && <p>{t('tripProfit.expectedHint')}</p>}
                {!isZero(profit.unpriced_quantity) && (
                  <p>{t('tripProfit.unpriced', { number: quantity(profit.unpriced_quantity) })}</p>
                )}
              </div>
            </>
          );
        }}
      </QueryView>
    </DetailSection>
  );
}
