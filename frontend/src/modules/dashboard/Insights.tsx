import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { MonthChart } from '../../shared/components/charts/MonthChart';
import { RankChart } from '../../shared/components/charts/RankChart';
import { Dotted } from '../../shared/components/Dotted';
import { usePage } from '../../shared/hooks/useCatalog';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useReport } from '../../shared/hooks/useReports';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { ReportView } from '../../shared/types';
import { todayIn } from '../../shared/utils/forms';
import { trendMonths } from '../reports/trendMonths';
import { useTripText } from '../trips/useTripText';

/** L'évolution et les meilleures ventes, tirées des rapports, puis les voyages en cours. Rien tant qu'il n'y a rien à montrer. */
export function Insights() {
  const can = usePermissions();
  const seesSales = can('view_reports') && can('view_sales');
  const seesResult =
    can('view_reports') && can('manage_profitability') && can('manage_landed_costs');
  return (
    <>
      {(seesSales || seesResult) && <Trend report={seesResult ? 'result' : 'sales'} />}
      <div className="grid items-start gap-6 empty:hidden lg:grid-cols-2">
        {seesSales && <BestProducts />}
        {can('view_trips') && <ActiveTrips />}
      </div>
    </>
  );
}

function Card({
  title,
  to,
  link,
  children,
}: {
  title: string;
  to: string;
  link: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        <Link to={to} className="text-sm underline underline-offset-2">
          {link}
        </Link>
      </div>
      {children}
    </section>
  );
}

const labelsOf = ({ report, columns }: ReportView) =>
  report.chart.map((key) => columns.find((column) => column.key === key)?.label ?? key);

function Trend({ report }: { report: 'result' | 'sales' }) {
  const { t } = useI18n();
  const thisMonth = todayIn(useWorkspace().currentWorkspace?.timezone).slice(0, 7);
  // Sans dates, l'API donne les douze derniers mois
  const { data } = useReport(report, { group: 'month' });
  if (!data) return null;
  const months = trendMonths(data.data, data.report.chart, thisMonth, thisMonth);
  if (months.length < 2) return null;
  return (
    <Card title={t('dashboard.trend')} to={`/reports/${report}`} link={t('report.see')}>
      <MonthChart label={t('dashboard.trend')} series={labelsOf(data)} months={months} />
    </Card>
  );
}

function BestProducts() {
  const { t } = useI18n();
  const { data } = useReport('sales', { group: 'product', per_page: 5 });
  if (!data || data.data.length < 2) return null;
  return (
    <Card
      title={t('dashboard.bestProducts')}
      to="/reports/sales?group=product"
      link={t('report.see')}
    >
      <RankChart
        label={t('dashboard.bestProducts')}
        series={labelsOf(data)}
        rows={data.data.map(({ id, values }) => ({
          key: id ?? 'none',
          name: <bdi>{String(values.label)}</bdi>,
          values: data.report.chart.map((key) => String(values[key] ?? '0')),
        }))}
      />
    </Card>
  );
}

function ActiveTrips() {
  const { t } = useI18n();
  const text = useTripText();
  const { data } = usePage('trips', { status: 'in_progress', per_page: 5 });
  if (!data?.items.length) return null;
  return (
    <Card
      title={t('dashboard.activeTrips')}
      to="/trips?status=in_progress"
      link={t('module.trips')}
    >
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {data.items.map((trip) => (
          <li key={trip.id} className="py-3 text-sm first:pt-0 last:pb-0">
            <Link to={`/trips/${trip.id}`} className="break-words font-medium hover:underline">
              {trip.name}
            </Link>
            <span className="mt-0.5 block text-neutral-600 dark:text-neutral-400">
              <Dotted parts={[text.destination(trip), text.dates(trip)]} />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
