import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { StatusBadge, StatusFilter } from '../../shared/components/StatusFilter';
import { useAll, usePage, useSupplierOptions } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Product } from '../../shared/types';

export function Products() {
  const { t, formatNumber } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { get, set, page } = useListParams();
  const search = get('search');
  const isActive = get('is_active');
  const category = get('category_id');
  const supplier = get('supplier_id');
  const categories = useAll('categories');
  const suppliers = useSupplierOptions();
  const query = usePage('products', {
    search,
    is_active: isActive,
    category_id: category,
    supplier_id: supplier,
    page,
  });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.products');

  const add = can('create_products') && (
    <Button asChild>
      <Link to="/products/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('product.new')}
      </Link>
    </Button>
  );
  /** « 1 carton = 40 pièces ». */
  const packaging = ({ packagings, base_unit }: Product) =>
    packagings
      .map(
        ({ unit, quantity }) =>
          `1 ${names.unit(unit)} = ${formatNumber(Number(quantity), { maximumFractionDigits: 3 })} ${base_unit.symbol}`
      )
      .join(' · ');

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('module.products')}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/reference?tab=categories">{t('reference.categories')}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/reference?tab=units">{t('reference.units')}</Link>
            </Button>
            {add}
          </>
        }
      />
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('product.search')} value={search ?? ''} onSearch={onSearch} />
        <select
          aria-label={t('product.category')}
          value={category ?? ''}
          onChange={(event) => set({ category_id: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('product.allCategories')}</option>
          {categories.data?.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {suppliers.data && suppliers.data.length > 0 && (
          <select
            aria-label={t('product.supplier')}
            value={supplier ?? ''}
            onChange={(event) => set({ supplier_id: event.target.value })}
            className="input h-11 w-auto max-w-full py-0"
          >
            <option value="">{t('product.allSuppliers')}</option>
            {suppliers.data.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
        <StatusFilter value={isActive} onChange={(value) => set({ is_active: value })} />
      </div>
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            search || isActive || category || supplier ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('product.empty')} action={add}>
                {t('product.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('common.name')}</th>
                      <th className="table-head hidden md:table-cell">{t('product.category')}</th>
                      <th className="table-head hidden lg:table-cell">{t('product.supplier')}</th>
                      <th className="table-head hidden lg:table-cell">{t('product.packagings')}</th>
                      <th className="table-head">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((product) => (
                      <tr key={product.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/products/${product.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {names.product(product)}
                          </Link>
                          <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                            <bdi>{product.code}</bdi>
                            {product.category && (
                              <span className="md:hidden"> · {product.category.name}</span>
                            )}
                          </span>
                        </td>
                        <td className="table-data hidden md:table-cell">
                          {product.category?.name ?? '—'}
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          {product.supplier?.name ?? '—'}
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          {packaging(product) || names.unit(product.base_unit)}
                        </td>
                        <td className="table-data">
                          <StatusBadge active={product.is_active} />
                        </td>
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
