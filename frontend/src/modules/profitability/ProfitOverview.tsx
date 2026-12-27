import type { ReactNode } from 'react';
import { DetailSection } from '../../shared/components/Details';
import { EmptyState } from '../../shared/components/EmptyState';
import { QueryView } from '../../shared/components/QueryView';
import { useProfitOverview } from '../../shared/hooks/useProfitability';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ProfitOverview as Overview } from '../../shared/types';
import { isZero, subtract } from '../../shared/utils/decimal';
import { Money } from '../../shared/components/Money';
import { PeriodFilter } from '../../shared/components/PeriodFilter';
import { usePeriod } from '../../shared/hooks/usePeriod';
import { useShares } from '../../shared/hooks/useShares';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';
/** Tout ce qui peut faire bouger le résultat ou la trésorerie d'un mois. */
const MOVES = [
  'revenue',
  'cost_of_goods',
  'late_costs',
  'stock_losses',
  'other_expenses',
  'collected',
  'refunded',
  'paid_purchases',
  'paid_expenses',
] as const;
const isIdle = (figures: Overview['total']) =>
  MOVES.every((name) => isZero(figures[name].replace('-', '')));

/** Des ventes au bénéfice net, puis l'argent réellement passé de main en main, mois par mois. */
export function ProfitOverview() {
  const { t } = useI18n();
  const period = usePeriod();
  const query = useProfitOverview({ from: period.from, to: period.to }, !period.problem);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodFilter period={period} />
      </div>
      {!period.problem && (
        <QueryView query={query}>
          {(overview) =>
            isIdle(overview.total) ? (
              <EmptyState title={t('profitability.nothing')}>
                {t('profitability.nothingHint')}
              </EmptyState>
            ) : (
              <div className="space-y-6">
                <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
                  <Statement overview={overview} />
                  <Cash total={overview.total} />
                </div>
                <Months months={overview.months} />
              </div>
            )
          }
        </QueryView>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  hint,
  strong = false,
  cost = false,
  children,
}: {
  label: string;
  value: string;
  hint?: string | false;
  strong?: boolean;
  /** Une charge normale de l'activité, à retrancher, et non une perte. */
  cost?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={
        strong ? 'border-t border-neutral-200 pt-3 font-semibold dark:border-neutral-700' : ''
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <dt className="min-w-0">{label}</dt>
        <dd className={`ms-auto ${strong ? 'text-lg' : ''}`}>
          <Money value={cost ? subtract('0', value) : value} ordinary={cost} />
        </dd>
      </div>
      {hint && <dd className={`font-normal ${muted}`}>{hint}</dd>}
      {children}
    </div>
  );
}

function Statement({ overview }: { overview: Overview }) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const share = useShares();
  const { total, other_expenses_by_category: categories } = overview;

  return (
    <DetailSection id="profit-statement" title={t('profitability.result')}>
      <dl className="space-y-3">
        <Row label={t('profitability.revenue')} value={total.revenue} />
        <Row cost label={t('profitability.goods')} value={total.cost_of_goods} />
        <Row
          strong
          label={t('profitability.gross')}
          value={total.gross_profit}
          hint={
            total.margin_percentage !== null &&
            total.markup_percentage !== null &&
            t('profitability.shares', {
              rate: share(total.margin_percentage),
              gap: share(total.markup_percentage),
            })
          }
        />
        {(
          [
            ['late', total.late_costs],
            ['losses', total.stock_losses],
          ] as const
        ).map(
          ([name, value]) =>
            !isZero(value.replace('-', '')) && (
              <Row
                key={name}
                label={t(`profitability.${name}`)}
                value={subtract('0', value)}
                hint={t(`profitability.${name}Hint`)}
              />
            )
        )}
        <Row
          cost
          label={t('profitability.other')}
          value={total.other_expenses}
          hint={t('profitability.otherHint')}
        >
          {categories.length > 0 && (
            <dd>
              <ul
                className={`mt-1 space-y-0.5 border-s-2 border-neutral-200 ps-3 dark:border-neutral-700 ${muted}`}
              >
                {categories.map(({ category, amount }) => (
                  <li key={category.id} className="flex justify-between gap-4">
                    <span className="min-w-0 break-words">{names.expenseCategory(category)}</span>
                    <Money value={subtract('0', amount)} ordinary />
                  </li>
                ))}
              </ul>
            </dd>
          )}
        </Row>
        <Row
          strong
          label={t('profitability.net')}
          value={total.net_profit}
          hint={
            total.net_margin_percentage !== null &&
            t('profitability.shareOfSales', { rate: share(total.net_margin_percentage) })
          }
        />
      </dl>
    </DetailSection>
  );
}

function Cash({ total }: { total: Overview['total'] }) {
  const { t } = useI18n();
  return (
    <DetailSection id="profit-cash" title={t('profitability.cash')}>
      <p className={muted}>{t('profitability.cashHint')}</p>
      <dl className="space-y-3">
        <Row label={t('profitability.collected')} value={total.collected} />
        {!isZero(total.refunded) && (
          <Row cost label={t('profitability.refunded')} value={total.refunded} />
        )}
        <Row cost label={t('profitability.paidPurchases')} value={total.paid_purchases} />
        <Row cost label={t('profitability.paidExpenses')} value={total.paid_expenses} />
        <Row strong label={t('profitability.cashFlow')} value={total.cash_flow} />
      </dl>
    </DetailSection>
  );
}

const COLUMNS = [
  { key: 'revenue', label: 'profitability.sales', className: 'hidden sm:table-cell' },
  { key: 'gross_profit', label: 'profitability.gross', className: '' },
  { key: 'net_profit', label: 'profitability.net', className: '' },
  { key: 'cash_flow', label: 'profitability.cash', className: 'hidden md:table-cell' },
] as const;

function Months({ months }: { months: Overview['months'] }) {
  const { t, formatDate } = useI18n();
  // Les mois d'avant la première opération n'apprennent rien
  const started = months.slice(months.findIndex((month) => !isIdle(month)));
  if (started.length < 2) return null;
  return (
    <section aria-labelledby="profit-months" className="card overflow-hidden">
      <h2 id="profit-months" className="p-5 font-semibold sm:px-6">
        {t('profitability.byMonth')}
      </h2>
      <table className="table">
        <thead className="table-header">
          <tr>
            <th className="table-head">{t('profitability.month')}</th>
            {COLUMNS.map(({ key, label, className }) => (
              <th key={key} className={`table-head text-end ${className}`}>
                {t(label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...started].reverse().map((month) => (
            <tr key={month.month} className="table-row last:border-0">
              <th scope="row" className="table-data text-start font-medium">
                {formatDate(`${month.month}-01`, {
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </th>
              {COLUMNS.map(({ key, className }) => (
                <td key={key} className={`table-data whitespace-nowrap text-end ${className}`}>
                  {isZero(month[key]) ? '—' : <Money value={month[key]} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
