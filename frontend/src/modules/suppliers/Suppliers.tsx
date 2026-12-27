import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { CountryOptions } from '../../shared/components/CountrySelect';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { StatusBadge, StatusFilter } from '../../shared/components/StatusFilter';
import { usePage } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';

export function Suppliers() {
  const { t } = useI18n();
  const can = usePermissions();
  const names = useReferenceNames();
  const { get, set, page } = useListParams();
  const search = get('search');
  const isActive = get('is_active');
  const country = get('country');
  const query = usePage('suppliers', { search, country, is_active: isActive, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.suppliers');

  const add = can('create_suppliers') && (
    <Button asChild>
      <Link to="/suppliers/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('supplier.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.suppliers')} actions={add} />
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('supplier.search')} value={search ?? ''} onSearch={onSearch} />
        <select
          aria-label={t('common.country')}
          value={country ?? ''}
          onChange={(event) => set({ country: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('common.allCountries')}</option>
          <CountryOptions />
        </select>
        <StatusFilter value={isActive} onChange={(value) => set({ is_active: value })} />
      </div>
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            search || isActive || country ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('supplier.empty')} action={add}>
                {t('supplier.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('common.name')}</th>
                      <th className="table-head hidden md:table-cell">{t('supplier.place')}</th>
                      <th className="table-head hidden lg:table-cell">{t('supplier.contact')}</th>
                      <th className="table-head">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((supplier) => {
                      const place = [
                        supplier.city,
                        supplier.country && names.country(supplier.country),
                      ]
                        .filter(Boolean)
                        .join(', ');
                      const contact = supplier.contacts[0];
                      const phone =
                        contact?.whatsapp ?? contact?.phone ?? contact?.mobile ?? supplier.phone;
                      return (
                        <tr key={supplier.id} className="table-row last:border-0">
                          <td className="table-data">
                            <Link
                              to={`/suppliers/${supplier.id}`}
                              className="break-words font-medium hover:underline"
                            >
                              {supplier.name}
                            </Link>
                            <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                              <bdi>{supplier.code}</bdi>
                              {place && <span className="md:hidden"> · {place}</span>}
                            </span>
                          </td>
                          <td className="table-data hidden md:table-cell">{place || '—'}</td>
                          <td className="table-data hidden lg:table-cell">
                            {contact?.name ?? '—'}
                            {phone && (
                              <bdi className="block text-neutral-500 dark:text-neutral-400">
                                {phone}
                              </bdi>
                            )}
                          </td>
                          <td className="table-data">
                            <StatusBadge active={supplier.is_active} />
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
    </div>
  );
}
