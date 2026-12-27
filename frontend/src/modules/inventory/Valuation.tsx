import { EmptyState } from '../../shared/components/EmptyState';
import { DetailSection } from '../../shared/components/Details';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useValuation } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { StockValuation } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';

const muted = 'text-sm text-neutral-600 dark:text-neutral-400';

/** Valeur du stock au coût de revient, par endroit et par catégorie. */
export function Valuation() {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const query = useValuation();

  return (
    <QueryView query={query}>
      {(valuation) =>
        valuation.products === 0 ? (
          <EmptyState title={t('stock.empty')}>{t('stock.emptyHint')}</EmptyState>
        ) : (
          <div className="space-y-6">
            <div>
              <p className={muted}>{t('stock.value')}</p>
              <p className="text-3xl font-semibold tabular-nums">
                <bdi>{amount(valuation.total_dzd)}</bdi>
              </p>
              <p className={`mt-1 max-w-prose ${muted}`}>{t('valuation.hint')}</p>
            </div>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Breakdown
                id="by-warehouse"
                title={t('valuation.byWarehouse')}
                total={valuation.total_dzd}
                lines={[
                  ...valuation.by_warehouse,
                  ...(isZero(valuation.in_transit_dzd)
                    ? []
                    : [
                        {
                          id: 'in_transit',
                          name: t('stock.inTransit'),
                          products: null,
                          value_dzd: valuation.in_transit_dzd,
                        },
                      ]),
                ]}
              />
              <Breakdown
                id="by-category"
                title={t('valuation.byCategory')}
                total={valuation.total_dzd}
                lines={valuation.by_category.map((line) => ({
                  ...line,
                  name: line.name ?? t('product.noCategory'),
                }))}
              />
            </div>
          </div>
        )
      }
    </QueryView>
  );
}

type Line = Omit<StockValuation['by_category'][number], 'products'> & { products: number | null };

function Breakdown({
  id,
  title,
  total,
  lines,
}: {
  id: string;
  title: string;
  total: string;
  lines: Line[];
}) {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  return (
    <DetailSection id={id} title={title}>
      <ul className="space-y-4">
        {lines.map((line) => {
          // Pour la longueur de la barre et le pourcentage affiché seulement
          const share = Number(line.value_dzd) / Number(total);
          return (
            <li key={line.id ?? 'none'}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="min-w-0 break-words font-medium">{line.name}</span>
                <bdi className="tabular-nums">{amount(line.value_dzd)}</bdi>
              </div>
              <div
                aria-hidden="true"
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
              >
                <div
                  className="h-full rounded-full bg-teal-600 dark:bg-teal-500"
                  style={{ width: `${share * 100}%` }}
                />
              </div>
              <p className={`mt-1 flex justify-between gap-4 ${muted}`}>
                <span>
                  {line.products !== null && t('valuation.products', { count: line.products })}
                </span>
                <bdi>{formatNumber(share, { style: 'percent', maximumFractionDigits: 1 })}</bdi>
              </p>
            </li>
          );
        })}
      </ul>
    </DetailSection>
  );
}
