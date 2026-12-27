import { useCallback, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { Dotted } from '../../shared/components/Dotted';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { SectionTabs } from '../../shared/components/SectionTabs';
import { StatusBadge, StatusFilter } from '../../shared/components/StatusFilter';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePage } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CustomerBalance } from './CustomerBalance';
import { CustomerForm } from './CustomerForm';
import { Receivables } from './Receivables';

export function Customers() {
  const { t } = useI18n();
  const can = usePermissions();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  usePageTitle('module.customers');

  const add = can('manage_customers') && (
    <Button onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('customer.new')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.customers')} subtitle={t('customer.subtitle')} actions={add} />
      <SectionTabs
        label={t('module.customers')}
        sections={[
          {
            id: 'list',
            label: t('customer.list'),
            visible: true,
            content: <CustomerList add={add} />,
          },
          {
            id: 'receivables',
            label: t('receivable.tab'),
            visible: true,
            content: <Receivables />,
          },
        ]}
      />
      {adding && (
        <CustomerForm
          onSaved={({ id }) => void navigate(`/customers/${id}`)}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

function CustomerList({ add }: { add: ReactNode }) {
  const { t } = useI18n();
  const { amount, day } = useAmounts();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    is_active: get('is_active'),
    owing: get('owing'),
  };
  // Qui doit de l'argent : le plus gros montant d'abord
  const query = usePage('customers', {
    ...filters,
    sort: filters.owing ? '-balance' : undefined,
    page,
  });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('customer.search')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <select
          aria-label={t('customer.balances')}
          value={filters.owing ?? ''}
          onChange={(event) => set({ owing: event.target.value })}
          className="input h-11 w-auto max-w-full py-0"
        >
          <option value="">{t('customer.allBalances')}</option>
          <option value="1">{t('customer.owing')}</option>
        </select>
        <StatusFilter value={filters.is_active} onChange={(value) => set({ is_active: value })} />
      </div>
      <QueryView query={query}>
        {({ items, meta, totals }) =>
          items.length === 0 ? (
            Object.values(filters).some(Boolean) ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('customer.empty')} action={add}>
                {t('customer.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {[
                  { label: t('customer.totalOwed'), value: amount(totals?.balance ?? '0') },
                  { label: t('customer.owingCount'), value: String(totals?.owing ?? 0) },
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
                      <th className="table-head">{t('common.name')}</th>
                      <th className="table-head hidden lg:table-cell">{t('common.phone')}</th>
                      <th className="table-head hidden md:table-cell">{t('customer.lastSale')}</th>
                      <th className="table-head text-end">{t('customer.owes')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((customer) => (
                      <tr key={customer.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/customers/${customer.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {customer.name}
                          </Link>
                          <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                            <Dotted parts={[customer.code, customer.city]} />
                          </span>
                          {!customer.is_active && <StatusBadge active={false} />}
                        </td>
                        <td className="table-data hidden lg:table-cell">
                          <bdi>{customer.phone ?? '—'}</bdi>
                        </td>
                        <td className="table-data hidden md:table-cell">
                          {customer.last_sale_date ? day(customer.last_sale_date) : '—'}
                        </td>
                        <td className="table-data text-end font-medium">
                          <CustomerBalance balance={customer.balance} />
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
