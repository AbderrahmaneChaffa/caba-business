import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePage } from '../../shared/hooks/useCatalog';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { TRIP_STATUSES } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { TripStatusBadge } from './TripStatusBadge';
import { useTripText } from './useTripText';

export function Trips() {
  const { t } = useI18n();
  const can = usePermissions();
  const text = useTripText();
  const { amount } = useAmounts();
  const { get, set, page } = useListParams();
  const search = get('search');
  const status = get('status');
  const query = usePage('trips', { search, status, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('module.trips');

  const add = can('create_trips') && (
    <Button asChild>
      <Link to="/trips/new">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('trip.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('module.trips')} actions={add} />
      <div className="flex flex-wrap gap-3">
        <SearchField label={t('trip.search')} value={search ?? ''} onSearch={onSearch} />
        <select
          aria-label={t('common.status')}
          value={status ?? ''}
          onChange={(event) => set({ status: event.target.value })}
          className="input h-11 w-auto py-0"
        >
          <option value="">{t('common.allStatuses')}</option>
          {TRIP_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`trip.status.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <QueryView query={query}>
        {({ items, meta }) =>
          items.length === 0 ? (
            search || status ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('trip.empty')} action={add}>
                {t('trip.emptyHint')}
              </EmptyState>
            )
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('trip.trip')}</th>
                      <th className="table-head hidden md:table-cell">{t('trip.destination')}</th>
                      <th className="table-head hidden md:table-cell">{t('trip.dates')}</th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('trip.budget')}
                      </th>
                      <th className="table-head">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((trip) => (
                      <tr key={trip.id} className="table-row last:border-0">
                        <td className="table-data">
                          <Link
                            to={`/trips/${trip.id}`}
                            className="break-words font-medium hover:underline"
                          >
                            {trip.name}
                          </Link>
                          <span className="mt-0.5 block text-neutral-500 dark:text-neutral-400">
                            <bdi>{trip.code}</bdi>
                            <span className="md:hidden"> · {text.destination(trip)}</span>
                          </span>
                          <span className="block text-neutral-500 dark:text-neutral-400 md:hidden">
                            {text.dates(trip)}
                          </span>
                        </td>
                        <td className="table-data hidden md:table-cell">
                          {text.destination(trip) || '—'}
                        </td>
                        <td className="table-data hidden md:table-cell">{text.dates(trip)}</td>
                        <td className="table-data hidden whitespace-nowrap text-end tabular-nums lg:table-cell">
                          {isZero(trip.budget_amount) ? (
                            '—'
                          ) : (
                            <bdi>{amount(trip.budget_amount)}</bdi>
                          )}
                        </td>
                        <td className="table-data">
                          <TripStatusBadge status={trip.status} />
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
