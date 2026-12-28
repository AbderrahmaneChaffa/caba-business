import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Dotted } from '../../shared/components/Dotted';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useAll } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useStockLevels, useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { STOCK_STATES } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { StockBadge } from './StockBadge';
import { useQuantities } from './useQuantities';
import { Filter } from '../../shared/components/Filters';

const muted = 'text-neutral-500 dark:text-neutral-400';

/** Ce qu'il reste de chaque produit. */
export function StockLevels() {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { amount, unitAmount } = useAmounts();
  const { of, packs } = useQuantities();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    category_id: get('category_id'),
    warehouse_id: get('warehouse_id'),
    state: get('state'),
  };
  const query = useStockLevels({ ...filters, page });
  const warehouses = useWarehouses();
  const categories = useAll('categories', can('view_products'));
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  const seesCosts = can('manage_landed_costs');

  const selects = [
    {
      name: 'state',
      label: t('common.status'),
      all: t('stock.allStates'),
      options: STOCK_STATES.map((value) => ({ value, label: t(`stock.state.${value}`) })),
      from: 1,
    },
    {
      name: 'warehouse_id',
      label: t('stock.warehouse'),
      all: t('stock.allWarehouses'),
      options: (warehouses.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
      from: 2,
    },
    {
      name: 'category_id',
      label: t('product.category'),
      all: t('product.allCategories'),
      options: (categories.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
      from: 1,
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('stock.search')} value={filters.search ?? ''} onSearch={onSearch} />
        {selects
          .filter(({ options, from }) => options.length >= from)
          .map(({ name, label, all, options }) => (
            <Filter
              key={name}
              label={label}
              all={all}
              value={filters[name]}
              options={options}
              onChange={(value) => set({ [name]: value })}
            />
          ))}
      </div>

      <QueryView query={query}>
        {({ data, meta, totals }) =>
          data.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('stock.empty')}>{t('stock.emptyHint')}</EmptyState>
            )
          ) : (
            <>
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {[
                  ...(totals.value_dzd === undefined
                    ? []
                    : [{ label: t('stock.value'), value: amount(totals.value_dzd) }]),
                  { label: t('stock.productsInStock'), value: String(totals.in_stock) },
                  { label: t('stock.toReorder'), value: String(totals.low) },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
                    <dd className="text-xl font-semibold tabular-nums">
                      <bdi>{value}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('adjust.product')}</th>
                      <th className="table-head hidden md:table-cell">{t('common.status')}</th>
                      <th className="table-head text-end">{t('stock.onHand')}</th>
                      {seesCosts && (
                        <th className="table-head hidden text-end sm:table-cell">
                          {t('stock.valueHere')}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((level) => (
                      <tr key={level.product.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/inventory/${level.product.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {names.product(level.product)}
                          </Link>
                          <span className={`mt-0.5 block ${muted}`}>
                            <Dotted parts={[level.product.code, level.product.category]} />
                          </span>
                          {level.state !== 'ok' && (
                            <span className="mt-1.5 block md:hidden">
                              <StockBadge state={level.state} />
                            </span>
                          )}
                        </td>
                        <td className="table-data hidden md:table-cell">
                          <StockBadge state={level.state} />
                        </td>
                        <td className="table-data text-end tabular-nums">
                          <bdi className="whitespace-nowrap font-medium">
                            {of(level.on_hand, level.product.base_unit)}
                          </bdi>
                          {packs(level.on_hand, level.product) && (
                            <span className={`block ${muted}`}>
                              <bdi>{packs(level.on_hand, level.product)}</bdi>
                            </span>
                          )}
                          {!isZero(level.reserved) && (
                            <span className={`block ${muted}`}>
                              {t('stock.reservedQuantity', {
                                amount: of(level.reserved, level.product.base_unit),
                              })}
                            </span>
                          )}
                          {!isZero(level.in_transit) && (
                            <span className={`block ${muted}`}>
                              {t('stock.inTransitQuantity', {
                                amount: of(level.in_transit, level.product.base_unit),
                              })}
                            </span>
                          )}
                        </td>
                        {seesCosts && (
                          <td className="table-data hidden text-end tabular-nums sm:table-cell">
                            <bdi className="whitespace-nowrap font-medium">
                              {amount(level.value_dzd ?? '0')}
                            </bdi>
                            {level.average_cost_dzd && (
                              <span className={`block whitespace-nowrap ${muted}`}>
                                <bdi>
                                  {unitAmount(level.average_cost_dzd)} /{' '}
                                  {level.product.base_unit.symbol}
                                </bdi>
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
