import { X } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useMovements, useProductStock, useWarehouses } from '../../shared/hooks/useStock';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { MOVEMENT_TYPES } from '../../shared/types';
import { MovementRows } from './MovementRows';
import { DateRangeFilter, FilterCombobox, FilterSelect } from '../../shared/components/Filters';

/** Journal du stock, filtré au besoin par produit depuis sa fiche. */
export function Movements() {
  const { t } = useI18n();
  const seesCosts = usePermissions()('manage_landed_costs');
  const names = useReferenceNames();
  const { get, set, page } = useListParams();
  const productId = get('product_id');
  const filters = {
    product_id: productId,
    type: get('type'),
    warehouse_id: get('warehouse_id'),
    from: get('from'),
    to: get('to'),
  };
  const query = useMovements({ ...filters, page });
  const product = useProductStock(productId);
  const warehouses = useWarehouses().data ?? [];

  return (
    <div className="space-y-6">
      {productId && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="font-medium">
            {t('movement.ofProduct', {
              name: product.data ? names.product(product.data.product) : '…',
            })}
          </span>
          <Button size="sm" variant="outline" onClick={() => set({ product_id: undefined })}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            {t('movement.showAll')}
          </Button>
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <FilterCombobox
          label={t('movement.type')}
          all={t('movement.allTypes')}
          value={filters.type}
          options={MOVEMENT_TYPES.filter((type) => seesCosts || type !== 'revaluation').map(
            (type) => ({ value: type, label: t(`movement.type.${type}`) })
          )}
          onChange={(type) => set({ type })}
        />
        {warehouses.length > 1 && (
          <FilterSelect
            label={t('stock.warehouse')}
            all={t('stock.allWarehouses')}
            value={filters.warehouse_id}
            options={warehouses.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(warehouse_id) => set({ warehouse_id })}
          />
        )}
        <DateRangeFilter
          from={filters.from}
          to={filters.to}
          onChange={set}
          labels={{ from: t('movement.from'), to: t('movement.to') }}
        />
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('movement.empty')}>{t('movement.emptyHint')}</EmptyState>
            )
          ) : (
            <>
              <div className="card px-4 sm:px-5">
                <MovementRows
                  movements={data}
                  label={t('stock.tab.movements')}
                  showProduct={!productId}
                />
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
