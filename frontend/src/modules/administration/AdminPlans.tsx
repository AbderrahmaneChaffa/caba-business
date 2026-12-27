import { Link } from 'react-router-dom';
import { Button } from '../../shared/components/Button';
import { PageHeader } from '../../shared/components/PageHeader';
import { QueryView } from '../../shared/components/QueryView';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { labelFor } from './adminLabels';
import { useAdminPlans } from './adminQueries';

export function AdminPlans() {
  const { t, formatNumber } = useI18n();
  const { amount } = useAmounts();
  const query = useAdminPlans();
  usePageTitle('admin.plans');

  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.plans')} subtitle={t('admin.plansText')} />
      <QueryView query={query}>
        {(plans) => (
          <ul className="grid gap-4 md:grid-cols-2">
            {plans.map((plan) => (
              <li key={plan.id} className="card flex flex-col gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{plan.name}</h2>
                    {!plan.is_active && (
                      <span className="badge-secondary">{t('admin.planHidden')}</span>
                    )}
                  </div>
                  <p className="mt-1">
                    <bdi className="font-medium">{amount(plan.price_monthly, plan.currency)}</bdi>{' '}
                    {t('pricing.perMonth')},{' '}
                    <bdi className="font-medium">{amount(plan.price_yearly, plan.currency)}</bdi>{' '}
                    {t('pricing.perYear')}
                  </p>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                    {t('admin.subscribers', { count: plan.subscribers ?? 0 })}
                  </p>
                </div>
                <dl className="space-y-1.5 text-sm">
                  {Object.entries(plan.limits).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4">
                      <dt className="text-neutral-600 dark:text-neutral-400">
                        {labelFor(t, 'admin.limit', key)}
                      </dt>
                      <dd className="tabular-nums">{formatNumber(value)}</dd>
                    </div>
                  ))}
                </dl>
                <Button asChild variant="outline" className="mt-auto self-start">
                  <Link to={`/admin/plans/${plan.id}`}>
                    {t('common.edit')}
                    <span className="sr-only">{plan.name}</span>
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </div>
  );
}
