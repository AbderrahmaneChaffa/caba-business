import { useCallback } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { FilterSelect } from '../../../shared/components/Filters';
import { Pagination } from '../../../shared/components/Pagination';
import { QueryView } from '../../../shared/components/QueryView';
import { SearchField } from '../../../shared/components/SearchField';
import { useListParams } from '../../../shared/hooks/useListParams';
import { useI18n } from '../../../shared/i18n/I18nProvider';
import { CASE_KINDS, CASE_STATUSES } from '../../../shared/types';
import { useMarketPage } from '../adminQueries';
import { CaseList } from './CaseList';

export function Cases() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const filters = { search: get('search'), kind: get('kind'), status: get('status') };
  const query = useMarketPage('cases', { ...filters, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <SearchField
          label={t('adminMarket.searchCases')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('adminMarket.kind')}
          all={t('adminMarket.allKinds')}
          value={filters.kind}
          options={CASE_KINDS.map((value) => ({ value, label: t(`adminMarket.kind.${value}`) }))}
          onChange={(kind) => set({ kind })}
        />
        <FilterSelect
          label={t('common.status')}
          all={t('common.allStatuses')}
          value={filters.status}
          options={CASE_STATUSES.map((value) => ({ value, label: t(`case.status.${value}`) }))}
          onChange={(status) => set({ status })}
        />
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t('common.noResult')} />
          ) : (
            <>
              <div className="card overflow-hidden">
                <CaseList cases={data} label={t('adminMarket.tab.cases')} />
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
