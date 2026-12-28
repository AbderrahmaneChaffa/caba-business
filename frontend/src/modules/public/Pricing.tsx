import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { planApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CycleSwitch } from '../../shared/components/CycleSwitch';
import { PlanLines } from '../../shared/components/PlanLines';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { BillingCycle, Plan } from '../../shared/types';

/** Offres lues depuis l'API : la page d'accueil ne peut pas afficher un tarif périmé. */
export function Pricing() {
  const { t } = useI18n();
  const [period, setPeriod] = useState<BillingCycle>('monthly');
  const {
    data: plans,
    isPending,
    isError,
    refetch,
  } = useQuery({ queryKey: queryKeys.plans(), queryFn: planApi.list });

  return (
    <>
      <div className="mt-8">
        <CycleSwitch value={period} label={t('pricing.title')} onChange={setPeriod} />
      </div>

      {isError ? (
        <Alert
          tone="error"
          className="mt-8"
          action={
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          }
        >
          {t('pricing.error')}
        </Alert>
      ) : (
        <ul aria-busy={isPending} className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isPending
            ? [0, 1, 2, 3].map((index) => <li key={index} className="skeleton h-72 rounded-xl" />)
            : plans.map((plan) => <PlanCard key={plan.slug} plan={plan} period={period} />)}
        </ul>
      )}
    </>
  );
}

function PlanCard({ plan, period }: { plan: Plan; period: BillingCycle }) {
  const { t, formatMoney } = useI18n();
  const price = period === 'monthly' ? plan.price_monthly : plan.price_yearly;
  const isTrialPlan = plan.trial_days > 0 && plan.slug === 'starter';

  return (
    <li
      className={clsx(
        'flex flex-col rounded-xl border p-6',
        isTrialPlan
          ? 'border-teal-600 dark:border-teal-400'
          : 'border-neutral-200 dark:border-neutral-800'
      )}
    >
      <h3 className="flex min-h-6 flex-wrap items-center justify-between gap-2 font-semibold">
        {plan.name}
        {isTrialPlan && (
          <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {t('pricing.trialPlan')}
          </span>
        )}
      </h3>
      <p className="mt-4 text-2xl font-semibold tabular-nums tracking-tight">
        {price === 0 ? t('pricing.free') : formatMoney(price, plan.currency)}
      </p>
      <p className="min-h-5 text-sm text-neutral-500 dark:text-neutral-400">
        {price > 0 && t(period === 'monthly' ? 'pricing.perMonth' : 'pricing.perYear')}
      </p>
      <div className="mt-5">
        <PlanLines limits={plan.limits} features={plan.features} />
      </div>
    </li>
  );
}
