import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { adminApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { DetailSection } from '../../shared/components/Details';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { AdminOverview as Overview } from '../../shared/types';
import { WeeklyBars } from './WeeklyBars';

export function AdminOverview() {
  const { t } = useI18n();
  usePageTitle('admin.overview');
  const query = useQuery({
    queryKey: queryKeys.admin('overview'),
    queryFn: adminApi.overview,
    staleTime: 0,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.overview')} subtitle={t('admin.overviewText')} />
      <QueryView query={query}>{(overview) => <Figures overview={overview} />}</QueryView>
    </div>
  );
}

function Figures({ overview }: { overview: Overview }) {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  const { users, workspaces, subscriptions, growth, alerts } = overview;
  const max = Math.max(1, ...growth.flatMap((week) => [week.users, week.workspaces]));

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          label={t('admin.users')}
          to="/admin/users"
          note={t('admin.usersNote', { count: users.active, total: users.suspended })}
        >
          {formatNumber(users.total)}
        </Tile>
        <Tile
          label={t('admin.workspaces')}
          to="/admin/workspaces"
          note={t('admin.workspacesNote', {
            count: workspaces.by_status.trial,
            total: workspaces.by_status.suspended,
          })}
        >
          {formatNumber(workspaces.total)}
        </Tile>
        <Tile
          label={t('admin.receivedMonth')}
          to="/admin/payments"
          note={t('admin.receivedMonthNote', { amount: amount(subscriptions.expected_monthly) })}
        >
          <bdi>{amount(subscriptions.received_month)}</bdi>
        </Tile>
        <Tile
          label={t('admin.trialsEnding')}
          to="/admin/subscriptions?status=trial"
          note={t('admin.trialsEndingNote')}
        >
          {formatNumber(subscriptions.trials_ending)}
        </Tile>
      </dl>

      <Attention alerts={alerts} subscriptions={subscriptions} />

      <div className="grid gap-4 lg:grid-cols-2">
        <WeeklyBars
          title={t('admin.growthUsers')}
          max={max}
          weeks={growth.map((item) => ({ week: item.week, count: item.users }))}
        />
        <WeeklyBars
          title={t('admin.growthWorkspaces')}
          max={max}
          weeks={growth.map((item) => ({ week: item.week, count: item.workspaces }))}
        />
      </div>

      <DetailSection id="by-plan" title={t('admin.byPlan')}>
        <table className="w-full text-sm">
          <thead className="text-neutral-600 dark:text-neutral-400">
            <tr>
              <th className="py-2 text-start font-medium">{t('admin.plan')}</th>
              <th className="py-2 text-end font-medium">{t('admin.subscriptionStatus.active')}</th>
              <th className="py-2 text-end font-medium">{t('admin.subscriptionStatus.trial')}</th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.by_plan.map(({ slug, name, active, trial }) => (
              <tr key={slug} className="border-t border-neutral-200 dark:border-neutral-800">
                <th scope="row" className="py-2.5 text-start font-medium">
                  {name}
                </th>
                <td className="py-2.5 text-end tabular-nums">{formatNumber(active)}</td>
                <td className="py-2.5 text-end tabular-nums">{formatNumber(trial)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DetailSection>
    </>
  );
}

function Tile({
  label,
  to,
  note,
  children,
}: {
  label: string;
  to: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <div className="card p-5">
      <dt className="text-sm text-neutral-600 dark:text-neutral-400">
        <Link to={to} className="rounded hover:underline">
          {label}
        </Link>
      </dt>
      <dd className="mt-2">
        <span className="block text-2xl font-semibold tracking-tight">{children}</span>
        <span className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400">{note}</span>
      </dd>
    </div>
  );
}

function Attention({ alerts, subscriptions }: Pick<Overview, 'alerts' | 'subscriptions'>) {
  const { t } = useI18n();
  const items = [
    {
      count: subscriptions.payments_waiting,
      label: 'admin.paymentsWaiting',
      to: '/admin/payments?status=in_review',
    },
    {
      count: subscriptions.unpaid,
      label: 'admin.unpaid',
      to: '/admin/subscriptions?status=past_due',
    },
    {
      count: alerts.failed_logins,
      label: 'admin.failedLogins',
      to: '/admin/logs?category=security&event=login_failed',
    },
    { count: alerts.errors, label: 'admin.errors', to: '/admin/logs?category=system' },
    { count: alerts.failed_jobs, label: 'admin.failedJobs', to: '/admin/system' },
  ] as const;
  const shown = items.filter(({ count }) => count > 0);
  if (shown.length === 0) return <Alert tone="success">{t('admin.allGood')}</Alert>;

  return (
    <Alert tone="warning">
      <p className="font-semibold">{t('admin.attention')}</p>
      <ul>
        {shown.map(({ label, count, to }) => (
          <li key={label}>
            <Link to={to} className="inline-block py-1 underline underline-offset-2">
              {t(label, { count })}
            </Link>
          </li>
        ))}
      </ul>
    </Alert>
  );
}
