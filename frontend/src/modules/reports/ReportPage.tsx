import { useParams } from 'react-router-dom';
import { FileSpreadsheet, FileText, X } from 'lucide-react';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { EmptyState } from '../../shared/components/EmptyState';
import { PageHeader } from '../../shared/components/PageHeader';
import { Pagination } from '../../shared/components/Pagination';
import { PeriodFilter } from '../../shared/components/PeriodFilter';
import { QueryView } from '../../shared/components/QueryView';
import { useListParams } from '../../shared/hooks/useListParams';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePeriod } from '../../shared/hooks/usePeriod';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReport, useReportExport, useReportList } from '../../shared/hooks/useReports';
import { useCustomerOptions } from '../../shared/hooks/useSales';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ReportInfo } from '../../shared/types';
import { ReportChart } from './ReportChart';
import { ReportTable } from './ReportTable';
import { DETAILS, dimensionsOf } from './reportLinks';

export function ReportPage() {
  const { t } = useI18n();
  const { report: key } = useParams();
  const query = useReportList();
  usePageTitle('module.reports');

  return (
    <QueryView query={query}>
      {(reports) => {
        const info = reports.find((report) => report.key === key);
        return info ? (
          <Report key={info.key} info={info} />
        ) : (
          <Alert tone="warning">{t('report.unknown')}</Alert>
        );
      }}
    </QueryView>
  );
}

const select = 'input h-11 w-auto min-w-0 max-w-full py-0';

function Report({ info }: { info: ReportInfo }) {
  const { t } = useI18n();
  const canExport = usePermissions()('export_reports');
  const { get, set, page } = useListParams();
  const { exporting, exportReport } = useReportExport();

  // Le résultat se calcule mois par mois : l'API le limite à cinq ans
  const isDetailable = info.groups.some(({ key }) => DETAILS.includes(key));
  const period = usePeriod({ isLimited: !isDetailable });
  const group = info.groups.find(({ key }) => key === get('group'))?.key ?? info.groups[0]?.key;
  const filters = Object.fromEntries(
    dimensionsOf(info).flatMap((key) => {
      const value = get(key);
      return value ? [[key, value]] : [];
    })
  );
  const problem = info.has_period ? period.problem : null;
  const isReady = !problem && (!info.requires || info.requires in filters);
  const criteria = {
    ...(info.has_period && { from: period.from, to: period.to }),
    group,
    ...filters,
  };
  const query = useReport(info.key, { ...criteria, sort: get('sort'), page }, isReady);
  const view = isReady ? query.data : undefined;
  const chips = view?.report.filters.filter(({ key }) => key !== info.requires) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={info.name}
        subtitle={info.description}
        back={{ to: '/reports', label: t('module.reports') }}
        actions={
          canExport &&
          isReady &&
          (
            [
              ['xlsx', 'report.excel', FileSpreadsheet],
              ['pdf', 'report.pdf', FileText],
            ] as const
          ).map(([format, label, Icon]) => (
            <Button
              key={format}
              variant="outline"
              loading={exporting === format}
              disabled={exporting !== null || !view?.meta.total}
              onClick={() =>
                void exportReport(info.key, format, { ...criteria, sort: get('sort') }, info.name)
              }
            >
              {exporting !== format && <Icon className="h-4 w-4" aria-hidden="true" />}
              {t(label)}
            </Button>
          ))
        }
      />

      <div className="flex flex-wrap items-end gap-3 empty:hidden">
        {info.requires === 'customer' && (
          <CustomerSelect
            value={get('customer') ?? ''}
            onChange={(customer) => set({ customer })}
          />
        )}
        {info.has_period && <PeriodFilter period={period} />}
        {info.groups.length > 1 && (
          <select
            aria-label={t('report.show')}
            value={group}
            // Une autre présentation n'a pas forcément la colonne qui servait à trier
            onChange={(event) => set({ group: event.target.value, sort: undefined })}
            className={select}
          >
            {info.groups.map(({ key, label }) => (
              <option key={key} value={key}>
                {DETAILS.includes(key)
                  ? label
                  : t('report.by', { name: label.toLocaleLowerCase() })}
              </option>
            ))}
          </select>
        )}
        {view && info.requires === null && view.data.length > 1 && (
          <select
            aria-label={t('profitability.sort')}
            value={get('sort') ?? ''}
            onChange={(event) => set({ sort: event.target.value })}
            className={`${select} xl:hidden`}
          >
            <option value="">{t('report.sortDefault')}</option>
            {view.columns.map(({ key, label, is_measure }) => (
              <option key={key} value={is_measure ? `-${key}` : key}>
                {t('report.sortBy', { name: label.toLocaleLowerCase() })}
              </option>
            ))}
          </select>
        )}
        {chips.map(({ key, label, name }) => (
          <button
            key={key}
            type="button"
            onClick={() => set({ [key]: undefined })}
            aria-label={t('report.removeFilter', { label: `${label} : ${name}` })}
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-neutral-100 px-3 text-sm hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700"
          >
            <span className="min-w-0 break-words text-start">
              {label} : <bdi className="font-medium">{name}</bdi>
            </span>
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>

      {!isReady ? (
        !problem && (
          <EmptyState title={t('report.chooseCustomer')}>
            {t('report.chooseCustomerHint')}
          </EmptyState>
        )
      ) : (
        <QueryView query={query}>
          {(view) =>
            view.data.length === 0 ? (
              <EmptyState title={t('report.empty')}>
                {t(info.has_period ? 'report.emptyPeriod' : 'report.emptyNow')}
              </EmptyState>
            ) : (
              <div className={query.isPlaceholderData ? 'space-y-6 opacity-60' : 'space-y-6'}>
                <ReportChart info={info} criteria={criteria} view={view} period={period} />
                <ReportTable
                  view={view}
                  sort={get('sort')}
                  onSort={info.requires ? undefined : (sort) => set({ sort })}
                  period={period}
                  search={{
                    ...filters,
                    ...(info.has_period && {
                      period: get('period'),
                      from: get('from'),
                      to: get('to'),
                    }),
                  }}
                />
                <Pagination
                  meta={view.meta}
                  onPage={(next) => {
                    set({ page: next });
                    window.scrollTo({ top: 0 });
                  }}
                />
                {!info.has_period && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {t('report.asOfNow')}
                  </p>
                )}
              </div>
            )
          }
        </QueryView>
      )}
    </div>
  );
}

function CustomerSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  const { data: customers } = useCustomerOptions();
  return (
    <select
      aria-label={t('customer.customer')}
      value={customers ? value : ''}
      onChange={(event) => onChange(event.target.value)}
      className={select}
    >
      <option value="">{t('report.chooseCustomer')}</option>
      {customers?.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
