import { useId, type ReactNode } from 'react';
import type { ListParams } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { MonthChart } from '../../shared/components/charts/MonthChart';
import { RankChart } from '../../shared/components/charts/RankChart';
import type { Period } from '../../shared/hooks/usePeriod';
import { useReport } from '../../shared/hooks/useReports';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ReportInfo, ReportRow, ReportView } from '../../shared/types';
import { add, isZero, subtract } from '../../shared/utils/decimal';
import { todayIn } from '../../shared/utils/forms';
import { DETAILS } from './reportLinks';
import { trendMonths } from './trendMonths';

const MAX_MONTHS = 24;
const MAX_ROWS = 8;

const amountOf = (values: ReportRow['values'], key: string) => String(values[key] ?? '0');
const isNothing = (value: string) => isZero(value.replace('-', ''));

interface Props {
  info: ReportInfo;
  criteria: ListParams;
  view: ReportView;
  period: Period;
}

/** Le même contenu que le tableau, d'un coup d'œil : l'évolution par mois, ou les plus gros montants. */
export function ReportChart({ info, criteria, view, period }: Props) {
  const { group, chart } = view.report;
  if (chart.length === 0) return null;
  const series = chart.map(
    (key) => view.columns.find((column) => column.key === key)?.label ?? key
  );
  if (group === 'month') return <Trend view={view} series={series} period={period} />;
  // Des opérations une à une ne se comparent pas ; des voyages, si
  if (DETAILS.includes(group) && info.key !== 'trips') return null;
  return <Ranking info={info} criteria={criteria} series={series} group={group} />;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="card space-y-4 p-5 sm:p-6">
      <h2 id={id} className="font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Trend({ view, series, period }: { view: ReportView; series: string[]; period: Period }) {
  const { t } = useI18n();
  const thisMonth = todayIn(useWorkspace().currentWorkspace?.timezone).slice(0, 7);
  const months = trendMonths(view.data, view.report.chart, period.to.slice(0, 7), thisMonth);
  if (months.length < 2) return null;
  const title =
    months.length > MAX_MONTHS
      ? t('report.lastMonths', { count: MAX_MONTHS })
      : t('profitability.byMonth');
  return (
    <Card title={title}>
      <MonthChart label={title} series={series} months={months.slice(-MAX_MONTHS)} />
    </Card>
  );
}

function Ranking({
  info,
  criteria,
  series,
  group,
}: {
  info: ReportInfo;
  criteria: ListParams;
  series: string[];
  group: string;
}) {
  const { t } = useI18n();
  // Toujours les plus gros montants, quel que soit l'ordre du tableau. Sans tri, c'est la même demande que lui.
  const { data } = useReport(info.key, { ...criteria, page: 1 });
  if (!data) return null;
  const { chart } = data.report;
  const isDetailed = DETAILS.includes(group);
  const rows = data.data.map(({ id, values }) => ({
    key: id ?? 'none',
    name: <bdi>{String(values[isDetailed ? 'trip' : 'label'])}</bdi>,
    values: chart.map((key) => amountOf(values, key)),
  }));
  const shown = rows.filter(({ values }) => !values.every(isNothing)).slice(0, MAX_ROWS);
  if (shown.length < 2) return null;

  const rest = chart.map((key, index) =>
    subtract(amountOf(data.totals, key), add(...shown.map(({ values }) => values[index] ?? '0')))
  );
  const title = isDetailed
    ? t('report.recentTrips')
    : t('report.by', {
        name: info.groups.find(({ key }) => key === group)?.label.toLocaleLowerCase() ?? '',
      });
  return (
    <Card title={title}>
      <RankChart
        label={title}
        series={series}
        rows={[
          ...shown,
          ...(isDetailed || rest.every(isNothing)
            ? []
            : [{ key: 'rest', name: t('report.others'), values: rest, isRest: true }]),
        ]}
      />
    </Card>
  );
}
