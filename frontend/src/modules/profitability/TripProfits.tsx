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
import { useTripProfits } from '../../shared/hooks/useProfitability';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { TripProfit } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { Money } from '../../shared/components/Money';
import { SortSelect } from '../../shared/components/SortSelect';
import { useShares } from '../../shared/hooks/useShares';

const SORTS = ['-departure_date', '-net_result', 'net_result', '-margin_percentage'] as const;
const muted = 'text-neutral-600 dark:text-neutral-400';

/** Tous les voyages côte à côte : ce qu'ils ont coûté, rapporté, et ce qu'on en attend encore. */
export function TripProfits() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const search = get('search');
  const query = useTripProfits({ search, sort: get('sort'), page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <SearchField
          label={t('profitability.searchTrips')}
          value={search ?? ''}
          onSearch={onSearch}
        />
        <SortSelect
          value={get('sort')}
          onChange={(sort) => set({ sort })}
          options={SORTS.map((value) => ({ value, label: t(`profitability.sort.trips.${value}`) }))}
        />
      </div>
      <QueryView query={query}>
        {({ data: rows, meta }) =>
          rows.length === 0 ? (
            search ? (
              <EmptyState title={t('common.noResult')}>{t('common.noResultHint')}</EmptyState>
            ) : (
              <EmptyState title={t('profitability.noTrips')}>
                {t('profitability.noTripsHint')}
              </EmptyState>
            )
          ) : (
            <>
              <div className="card overflow-hidden">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-head">{t('trip.trip')}</th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('tripProfit.cost')}
                      </th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('profitability.sales')}
                      </th>
                      <th className="table-head hidden text-end lg:table-cell">
                        {t('profitability.gross')}
                      </th>
                      <th className="table-head text-end">{t('tripProfit.result')}</th>
                      <th className="table-head hidden text-end sm:table-cell">
                        {t('tripProfit.expected')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <Row key={row.trip.id} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
              <div className={`max-w-prose space-y-1 text-sm ${muted}`}>
                <p>{t('tripProfit.resultHint')}</p>
                <p>{t('tripProfit.expectedHint')}</p>
              </div>
            </>
          )
        }
      </QueryView>
    </div>
  );
}

function Row({ row }: { row: TripProfit }) {
  const { t } = useI18n();
  const { amount, day } = useAmounts();
  const share = useShares();
  const can = usePermissions();
  const { trip } = row;
  const hasSales = !isZero(row.revenue);

  return (
    <tr className="table-row last:border-0">
      <td className="table-data">
        {can('view_trips') ? (
          <Link to={`/trips/${trip.id}`} className="break-words font-medium hover:underline">
            {trip.name}
          </Link>
        ) : (
          <span className="break-words font-medium">{trip.name}</span>
        )}
        <span className={`mt-0.5 block ${muted}`}>
          <Dotted
            parts={[
              trip.departure_date && day(trip.departure_date),
              row.recovered_percentage !== null &&
                t('tripProfit.recoveredShare', { rate: share(row.recovered_percentage) }),
            ]}
          />
        </span>
        {/* Les colonnes ne tiennent pas sur un petit écran */}
        <span className={`mt-1 block space-y-0.5 lg:hidden ${muted}`}>
          <span className="block">
            {t('tripProfit.cost')} : <bdi>{amount(row.total_cost)}</bdi>
          </span>
          <span className="block">
            {t('profitability.sales')} : <bdi>{amount(row.revenue)}</bdi>
          </span>
          {hasSales && (
            <span className="block">
              {t('profitability.gross')} : <Money value={row.gross_profit} />
            </span>
          )}
          <span className="block sm:hidden">
            {t('tripProfit.expected')} : <Money value={row.expected_result} />
          </span>
        </span>
      </td>
      <td className="table-data hidden whitespace-nowrap text-end lg:table-cell">
        <Money value={row.total_cost} />
      </td>
      <td className="table-data hidden whitespace-nowrap text-end lg:table-cell">
        <Money value={row.revenue} />
      </td>
      <td className="table-data hidden whitespace-nowrap text-end lg:table-cell">
        {hasSales ? <Money value={row.gross_profit} /> : '—'}
        {hasSales && row.margin_percentage !== null && (
          <bdi className={`block ${muted}`}>{share(row.margin_percentage)}</bdi>
        )}
      </td>
      <td className="table-data whitespace-nowrap text-end font-medium">
        <Money value={row.net_result} />
      </td>
      <td className="table-data hidden whitespace-nowrap text-end sm:table-cell">
        <Money value={row.expected_result} />
        {!isZero(row.unpriced_quantity) && (
          <span className={`block whitespace-normal text-xs ${muted}`}>
            {t('tripProfit.partial')}
          </span>
        )}
      </td>
    </tr>
  );
}
