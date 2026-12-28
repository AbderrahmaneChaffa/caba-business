import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { queryKeys, workspaceApi } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { usePermissions } from '../../shared/hooks/usePermissions';
import { useSupportAccesses } from '../../shared/hooks/useSupportAccesses';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { Dashboard as DashboardData, DashboardTotal } from '../../shared/types';
import { daysUntil } from '../../shared/utils/daysUntil';
import { isZero } from '../../shared/utils/decimal';
import { Insights } from './Insights';

const CARDS: {
  key: Exclude<keyof DashboardData['overview'], 'margin'>;
  label: MessageId;
  empty: MessageId;
  /** Rapport qui détaille ce total depuis le début. */
  report: string;
}[] = [
  {
    key: 'revenue',
    label: 'dashboard.revenue',
    empty: 'dashboard.revenueEmpty',
    report: '/reports/sales?period=all&group=operation',
  },
  {
    key: 'receivable',
    label: 'dashboard.receivable',
    empty: 'dashboard.receivableEmpty',
    report: '/reports/receivables',
  },
  {
    key: 'purchases',
    label: 'dashboard.purchases',
    empty: 'dashboard.purchasesEmpty',
    report: '/reports/purchases?period=all&group=operation',
  },
  {
    key: 'expenses',
    label: 'dashboard.expenses',
    empty: 'dashboard.expensesEmpty',
    report: '/reports/expenses?period=all&group=operation',
  },
];

/** Tous les chiffres viennent de l'API ; sans donnée, la carte le dit au lieu d'afficher un exemple. */
export function Dashboard() {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const errorMessage = useErrorMessage();
  usePageTitle('nav.dashboard');

  const workspaceId = currentWorkspace?.id ?? '';
  const { data, error, refetch, isFetching, isPaused } = useQuery({
    queryKey: queryKeys.workspaces.dashboard(workspaceId),
    queryFn: () => workspaceApi.dashboard(workspaceId),
    enabled: workspaceId !== '',
    staleTime: 30_000,
  });
  const can = usePermissions();
  const seesCosts = can('manage_landed_costs');
  const seesReports = can('view_reports');
  const margin = data?.overview.margin ?? null;
  const stockValue = data?.stock?.value ?? null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl rtl:tracking-normal">
          {t('dashboard.greeting', { name: user?.name ?? '' })}
        </h1>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">
          {t('dashboard.subtitle', { workspace: currentWorkspace?.name ?? '' })}
        </p>
      </div>

      <PendingSupport workspaceId={workspaceId} />

      {error && !data ? (
        <Alert
          tone="error"
          action={
            <Button size="sm" variant="outline" loading={isFetching} onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          }
        >
          {t('dashboard.error')} {errorMessage(error)}
        </Alert>
      ) : isPaused && !data ? (
        <Alert tone="info">{t('offline.needsNetwork')}</Alert>
      ) : (
        <>
          {data && <TrialNotice subscription={data.subscription} />}
          {data?.stock && data.stock.low > 0 && <LowStock count={data.stock.low} />}
          <dl
            aria-busy={!data}
            className={`grid gap-4 sm:grid-cols-2 ${seesCosts ? 'lg:grid-cols-3' : 'xl:grid-cols-4'}`}
          >
            {CARDS.map(({ key, label, empty, report }) => (
              <div key={key} className="card relative p-5">
                <dt className="text-sm text-neutral-600 dark:text-neutral-400">{t(label)}</dt>
                <dd className="mt-2">
                  {data ? (
                    <Total
                      total={data.overview[key]}
                      currency={data.currency}
                      empty={t(empty)}
                      to={seesReports ? report : undefined}
                    />
                  ) : (
                    <span className="skeleton block h-8 w-28" />
                  )}
                </dd>
              </div>
            ))}
            {seesCosts && (
              <div className="card p-5">
                <dt className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('dashboard.margin')}
                </dt>
                <dd className="mt-2">
                  {data ? (
                    <Figure
                      value={margin?.gross_profit ?? null}
                      currency={data.currency}
                      detail={
                        margin?.margin_percentage
                          ? t('sale.gainShare', {
                              number: formatNumber(Number(margin.margin_percentage), {
                                maximumFractionDigits: 1,
                              }),
                            })
                          : t('dashboard.marginEmpty')
                      }
                    />
                  ) : (
                    <span className="skeleton block h-8 w-28" />
                  )}
                </dd>
              </div>
            )}
            {stockValue !== null && (
              <div className="card relative p-5">
                <dt className="text-sm text-neutral-600 dark:text-neutral-400">
                  {t('dashboard.stock')}
                </dt>
                <dd className="mt-2">
                  <Figure
                    value={isZero(stockValue) ? null : stockValue}
                    currency={data?.currency ?? ''}
                    detail={t(isZero(stockValue) ? 'dashboard.stockEmpty' : 'dashboard.stockHint')}
                    to={seesReports ? '/reports/stock' : undefined}
                  />
                </dd>
              </div>
            )}
          </dl>
          <Insights />
        </>
      )}

      {!error && <Activity items={data?.recent_activity} />}
    </div>
  );
}

/** Une demande du support attend une réponse : l'e-mail a pu passer inaperçu. */
function PendingSupport({ workspaceId }: { workspaceId: string }) {
  const { t } = useI18n();
  const canDecide = usePermissions()('manage_workspace');
  const { data } = useSupportAccesses(workspaceId, canDecide);
  if (!canDecide || !data?.some(({ status }) => status === 'pending')) return null;
  return (
    <Alert
      tone="warning"
      action={
        <Button asChild size="sm" variant="outline">
          <Link to="/settings">{t('support.answer')}</Link>
        </Button>
      }
    >
      {t('support.pendingAlert')}
    </Alert>
  );
}

function Total({
  total,
  currency,
  empty,
  to,
}: {
  total: DashboardTotal | null;
  currency: string;
  empty: string;
  to: string | undefined;
}) {
  const { t } = useI18n();
  return !total || total.count === 0 ? (
    <Figure value={null} currency={currency} detail={empty} />
  ) : (
    <Figure
      value={total.total}
      currency={currency}
      detail={t('dashboard.operations', { count: total.count })}
      to={to}
    />
  );
}

/** Montant et ce qu'il recouvre ; un tiret quand il n'y a encore rien à compter. */
function Figure({
  value,
  currency,
  detail,
  to,
}: {
  value: string | null;
  currency: string;
  detail: string;
  /** Rapport qui détaille le montant : toute la carte s'ouvre. */
  to?: string | undefined;
}) {
  const { formatMoney } = useI18n();
  const amount = value === null ? null : formatMoney(Number(value), currency);
  return (
    <>
      {amount === null ? (
        <span
          aria-hidden="true"
          className="block text-2xl font-semibold text-neutral-400 dark:text-neutral-600"
        >
          —
        </span>
      ) : (
        <span className="block text-2xl font-semibold tracking-tight">
          {to ? (
            <Link
              to={to}
              className="rounded after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-teal-500"
            >
              {amount}
            </Link>
          ) : (
            amount
          )}
        </span>
      )}
      <span className="mt-1 block text-sm text-neutral-600 dark:text-neutral-400">{detail}</span>
    </>
  );
}

function LowStock({ count }: { count: number }) {
  const { t } = useI18n();
  return (
    <Alert
      tone="warning"
      action={
        <Button asChild size="sm" variant="outline">
          <Link to="/inventory?state=low">{t('dashboard.lowStockSee')}</Link>
        </Button>
      }
    >
      {t('dashboard.lowStock', { count })}
    </Alert>
  );
}

function TrialNotice({ subscription }: { subscription: DashboardData['subscription'] }) {
  const { t } = useI18n();
  const seesPlans = usePermissions()('view_subscription');
  if (subscription?.status !== 'trial' || !subscription.trial_ends_at) return null;
  const days = daysUntil(subscription.trial_ends_at);
  return (
    <Alert
      tone={days <= 3 ? 'warning' : 'info'}
      action={
        seesPlans && (
          <Button asChild size="sm" variant="outline">
            <Link to="/subscriptions">{t('subscription.seePlans')}</Link>
          </Button>
        )
      }
    >
      {t('dashboard.trial', { plan: subscription.plan, days })}
    </Alert>
  );
}

function Activity({ items }: { items: DashboardData['recent_activity'] | undefined }) {
  const { t, formatDate } = useI18n();
  return (
    <section aria-labelledby="activity-title" aria-busy={!items} className="card p-5 sm:p-6">
      <h2 id="activity-title" className="font-semibold">
        {t('dashboard.activity')}
      </h2>
      {items ? (
        <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
          {items.map(({ type, label, at }) => (
            <li
              key={`${type}-${label}-${at}`}
              className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-3 text-sm"
            >
              <span>{t(`dashboard.activity.${type}`, { label: label ?? '' })}</span>
              <time dateTime={at} className="text-neutral-500 dark:text-neutral-400">
                {formatDate(at, { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="skeleton h-5" />
          <div className="skeleton h-5" />
          <div className="skeleton h-5 w-2/3" />
        </div>
      )}
    </section>
  );
}
