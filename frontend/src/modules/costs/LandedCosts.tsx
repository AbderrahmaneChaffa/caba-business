import { useState } from 'react';
import { ChevronDown, History } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useLandedCost } from '../../shared/hooks/useCatalog';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { LandedCostLine, LandedCostReport } from '../../shared/types';
import { add, divide, isZero } from '../../shared/utils/decimal';
import { CostVersions } from './CostVersions';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';
/** Au-delà, un voyage de plusieurs dizaines de produits noierait le reste de sa fiche. */
const SHOWN = 8;

const BADGE: Record<LandedCostReport['status'], string> = {
  actual: 'badge-success',
  estimated: 'badge-secondary',
  incomplete: 'badge-warning',
};

/** Coût de revient des produits d'un achat ou d'un voyage, dépenses comprises. */
export function LandedCosts({ of, id }: { of: 'purchases' | 'trips'; id: string }) {
  const { t } = useI18n();
  const query = useLandedCost(of, id);
  // Rien d'acheté : il n'y a pas encore de coût à montrer
  if (query.data?.items.length === 0) return null;

  return (
    <DetailSection
      id="landed-cost"
      title={t('landed.title')}
      actions={
        query.data && (
          <span className={BADGE[query.data.status]}>
            {t(`landed.status.${query.data.status}`)}
          </span>
        )
      }
    >
      <QueryView query={query}>{(report) => <Report report={report} />}</QueryView>
    </DetailSection>
  );
}

function Report({ report }: { report: LandedCostReport }) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const [all, setAll] = useState(false);
  const [versionsOf, setVersionsOf] = useState<LandedCostLine | null>(null);
  const { items, trip_total_dzd: tripTotal, not_carried_dzd: notCarried } = report;
  const figures = [
    { label: t('landed.goods'), value: report.product_cost_dzd },
    { label: t('landed.expenses'), value: report.expenses_dzd },
    ...(notCarried && !isZero(notCarried)
      ? [{ label: t('landed.notCarried'), value: notCarried }]
      : []),
  ];

  return (
    <>
      {report.status === 'incomplete' && (
        <Alert tone="warning">
          {t('landed.incompleteHint', {
            amount: amount(add(report.pending_dzd, report.unallocated_dzd)),
          })}
        </Alert>
      )}
      {report.status === 'estimated' && <Alert tone="info">{t('landed.estimatedHint')}</Alert>}

      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {(all ? items : items.slice(0, SHOWN)).map((line) => (
          <CostLine
            key={line.purchase_item_id}
            line={line}
            showPurchase={tripTotal !== undefined}
            onVersions={() => setVersionsOf(line)}
          />
        ))}
      </ul>
      {!all && items.length > SHOWN && (
        <Button variant="outline" size="sm" onClick={() => setAll(true)}>
          {t('landed.showAll', { count: items.length })}
        </Button>
      )}

      <dl className="space-y-1 border-t border-neutral-200 pt-4 tabular-nums dark:border-neutral-800">
        {figures.map(({ label, value }) => (
          <div key={label} className={`flex justify-between gap-4 ${muted}`}>
            <dt>{label}</dt>
            <dd>
              <bdi>{amount(value)}</bdi>
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 pt-1 text-lg font-semibold">
          <dt>{t(tripTotal ? 'landed.tripTotal' : 'landed.total')}</dt>
          <dd>
            <bdi>{amount(tripTotal ?? report.total_dzd)}</bdi>
          </dd>
        </div>
      </dl>
      {report.trip_in_progress && <p className={muted}>{t('landed.tripInProgress')}</p>}
      {versionsOf && <CostVersions line={versionsOf} onClose={() => setVersionsOf(null)} />}
    </>
  );
}

function CostLine({
  line,
  showPurchase,
  onVersions,
}: {
  line: LandedCostLine;
  showPurchase: boolean;
  onVersions: () => void;
}) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { amount, unitAmount, quantity } = useAmounts();
  const unit = line.base_unit;
  const each = (total: string) => unitAmount(divide(total, line.quantity_base, 4));
  const parts = [
    { key: 'price', label: t('landed.purchasePrice'), value: line.product_cost_dzd },
    ...line.by_category.map(({ category, amount_dzd }) => ({
      key: category.id,
      label: names.expenseCategory(category),
      value: amount_dzd,
    })),
  ];

  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words font-medium">
            {names.product(line.product)}
            {line.variant && ` · ${line.variant}`}
          </p>
          <p className={muted}>
            {showPurchase && (
              <>
                <bdi>{line.purchase.code}</bdi> ·{' '}
              </>
            )}
            <bdi>
              {quantity(line.quantity_base)} {unit}
            </bdi>
            {line.is_estimated && ` · ${t('landed.status.estimated')}`}
          </p>
        </div>
        <p className="text-end tabular-nums">
          <bdi className="block whitespace-nowrap text-lg font-semibold">
            {unitAmount(line.unit_cost_dzd)}
          </bdi>
          <span className={`block ${muted}`}>{t('landed.each', { unit })}</span>
          {line.currency !== 'DZD' && (
            <bdi className={`block whitespace-nowrap ${muted}`}>
              {t('landed.or', { amount: unitAmount(line.unit_cost, line.currency) })}
            </bdi>
          )}
        </p>
      </div>

      <details className="group mt-1">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm underline [&::-webkit-details-marker]:hidden">
          {t('landed.detail')}
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <table className="table">
          <thead>
            <tr className={muted}>
              <td />
              <th scope="col" className="pb-1 ps-3 text-end font-normal">
                {t('landed.each', { unit })}
              </th>
              <th scope="col" className="pb-1 ps-3 text-end font-normal">
                {t('landed.forAll', { count: Number(line.quantity_base), unit })}
              </th>
            </tr>
          </thead>
          <tbody>
            {parts.map(({ key, label, value }) => (
              <tr key={key} className="border-t border-neutral-200 dark:border-neutral-800">
                <th scope="row" className="break-words py-2 text-start font-normal">
                  {label}
                </th>
                <td className="whitespace-nowrap py-2 ps-3 text-end tabular-nums">
                  <bdi>{each(value)}</bdi>
                </td>
                <td className="whitespace-nowrap py-2 ps-3 text-end tabular-nums">
                  <bdi>{amount(value)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-neutral-300 font-semibold dark:border-neutral-700">
              <th scope="row" className="py-2 text-start">
                {t('landed.title')}
              </th>
              <td className="whitespace-nowrap py-2 ps-3 text-end tabular-nums">
                <bdi>{unitAmount(line.unit_cost_dzd)}</bdi>
              </td>
              <td className="whitespace-nowrap py-2 ps-3 text-end tabular-nums">
                <bdi>{amount(line.total_dzd)}</bdi>
              </td>
            </tr>
          </tfoot>
        </table>
        {line.version > 1 && (
          <Button variant="ghost" size="sm" onClick={onVersions}>
            <History className="h-4 w-4" aria-hidden="true" />
            {t('landed.history')}
          </Button>
        )}
      </details>
    </li>
  );
}
