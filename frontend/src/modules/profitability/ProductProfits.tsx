import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Dotted } from '../../shared/components/Dotted';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useProductProfits } from '../../shared/hooks/useProfitability';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { add } from '../../shared/utils/decimal';
import { useQuantities } from '../inventory/useQuantities';
import { Money } from '../../shared/components/Money';
import { PeriodFilter } from '../../shared/components/PeriodFilter';
import { SortSelect } from '../../shared/components/SortSelect';
import { priceLink } from './priceLink';
import { usePeriod } from '../../shared/hooks/usePeriod';
import { useShares } from '../../shared/hooks/useShares';

const SORTS = [
  '-gross_profit',
  'gross_profit',
  '-revenue',
  '-margin_percentage',
  'margin_percentage',
] as const;
const muted = 'text-neutral-600 dark:text-neutral-400';

/** Ce que chaque produit a rapporté pendant la période. */
export function ProductProfits() {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const { of } = useQuantities();
  const names = useReferenceNames();
  const share = useShares();
  const seesProducts = usePermissions()('view_products');
  const { get, set, page } = useListParams();
  const period = usePeriod();
  const search = get('search');
  const query = useProductProfits(
    { from: period.from, to: period.to, search, sort: get('sort'), page },
    !period.problem
  );
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <SearchField
          label={t('profitability.searchProducts')}
          value={search ?? ''}
          onSearch={onSearch}
        />
        <PeriodFilter period={period} />
        <SortSelect
          value={get('sort')}
          onChange={(sort) => set({ sort })}
          options={SORTS.map((value) => ({
            value,
            label: t(`profitability.sort.products.${value}`),
          }))}
        />
      </div>
      {!period.problem && (
        <QueryView query={query}>
          {({ data: rows, meta }) =>
            rows.length === 0 ? (
              search ? (
                <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
              ) : (
                <EmptyState title={t('profitability.nothing')}>
                  {t('profitability.nothingHint')}
                </EmptyState>
              )
            ) : (
              <>
                <div className="card overflow-hidden">
                  <table className="table">
                    <thead className="table-header">
                      <tr>
                        <th className="table-head">{t('price.product')}</th>
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('profitability.sales')}
                        </th>
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('profitability.cost')}
                        </th>
                        <th className="table-head text-end">{t('profitability.profit')}</th>
                        <th className="table-head hidden text-end md:table-cell">
                          {t('profitability.margin')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const cost = add(row.cost, row.late_costs);
                        const margin = row.margin_percentage && share(row.margin_percentage);
                        return (
                          <tr key={row.product.id} className="table-row last:border-0">
                            <td className="table-data">
                              <Link
                                to={
                                  seesProducts
                                    ? `/products/${row.product.id}`
                                    : priceLink(row.product.id)
                                }
                                className="break-words font-medium hover:underline"
                              >
                                {names.product(row.product)}
                              </Link>
                              <span className={`mt-0.5 block ${muted}`}>
                                <Dotted
                                  parts={[
                                    row.product.code,
                                    of(row.quantity, row.product.base_unit),
                                  ]}
                                />
                              </span>
                              {/* Les colonnes ne tiennent pas sur un téléphone */}
                              <span className={`block sm:hidden ${muted}`}>
                                {t('profitability.sales')} : <bdi>{amount(row.revenue)}</bdi>
                              </span>
                              <span className={`block sm:hidden ${muted}`}>
                                {t('profitability.cost')} : <bdi>{amount(cost)}</bdi>
                              </span>
                            </td>
                            <td className="table-data hidden whitespace-nowrap text-end sm:table-cell">
                              <Money value={row.revenue} />
                            </td>
                            <td className="table-data hidden whitespace-nowrap text-end sm:table-cell">
                              <Money value={cost} />
                            </td>
                            <td className="table-data whitespace-nowrap text-end font-medium">
                              <Money value={row.gross_profit} />
                              {margin && (
                                <bdi className={`block font-normal md:hidden ${muted}`}>
                                  {margin}
                                </bdi>
                              )}
                            </td>
                            <td className="table-data hidden whitespace-nowrap text-end tabular-nums md:table-cell">
                              <bdi>{margin ?? '—'}</bdi>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={meta} onPage={(next) => set({ page: next })} />
              </>
            )
          }
        </QueryView>
      )}
    </div>
  );
}
