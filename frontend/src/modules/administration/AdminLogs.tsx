import { useCallback } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { Field } from '../../shared/components/Field';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { QueryView } from '../../shared/components/QueryView';
import { SearchField } from '../../shared/components/SearchField';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { LOG_CATEGORIES } from '../../shared/types';
import { labelFor } from './adminLabels';
import { useAdminPage } from './adminQueries';
import { FilterSelect } from './FilterSelect';
import { LogList } from './LogList';

export function AdminLogs() {
  const { t } = useI18n();
  const { get, set, page } = useListParams();
  const filters = {
    search: get('search'),
    category: get('category'),
    event: get('event'),
    from: get('from'),
    to: get('to'),
  };
  const query = useAdminPage('logs', { ...filters, page });
  const onSearch = useCallback((value: string) => set({ search: value }), [set]);
  usePageTitle('admin.logs');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.logs')} subtitle={t('admin.logsText')} />
      <div className="flex flex-wrap items-end gap-3">
        <SearchField
          label={t('admin.searchLogs')}
          value={filters.search ?? ''}
          onSearch={onSearch}
        />
        <FilterSelect
          label={t('admin.logs')}
          all={t('admin.allCategories')}
          value={filters.category}
          options={LOG_CATEGORIES.map((value) => ({ value, label: t(`admin.category.${value}`) }))}
          onChange={(category) => set({ category, event: '' })}
        />
        <Field
          label={t('admin.from')}
          type="date"
          value={filters.from ?? ''}
          max={filters.to}
          onChange={(event) => set({ from: event.target.value })}
        />
        <Field
          label={t('admin.to')}
          type="date"
          value={filters.to ?? ''}
          min={filters.from}
          onChange={(event) => set({ to: event.target.value })}
        />
        {filters.event && (
          <Button variant="outline" onClick={() => set({ event: '' })}>
            <X className="h-4 w-4" aria-hidden="true" />
            {labelFor(t, 'admin.event', filters.event)}
            <span className="sr-only">{t('expense.clearFilter')}</span>
          </Button>
        )}
      </div>
      <QueryView query={query}>
        {({ data, meta }) =>
          data.length === 0 ? (
            <EmptyState title={t('admin.noLog')}>{t('common.noResultHint')}</EmptyState>
          ) : (
            <>
              <div className="card">
                <LogList logs={data} label={t('admin.logs')} />
              </div>
              <Pagination meta={meta} onPage={(next) => set({ page: next })} />
            </>
          )
        }
      </QueryView>
    </div>
  );
}
