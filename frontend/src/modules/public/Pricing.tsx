import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Check } from 'lucide-react';
import { planApi, queryKeys } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Plan } from '../../shared/types';

const FEATURES = [
  'multi_currency',
  'advanced_analytics',
  'api_access',
  'priority_support',
] as const;
type Period = 'monthly' | 'yearly';

/** Offres lues depuis l'API : la page d'accueil ne peut pas afficher un tarif périmé. */
export function Pricing() {
  const { t } = useI18n();
  const [period, setPeriod] = useState<Period>('monthly');
  const {
    data: plans,
    isPending,
    isError,
    refetch,
  } = useQuery({ queryKey: queryKeys.plans(), queryFn: planApi.list });

  return (
    <>
      <div
        role="group"
        aria-label={t('pricing.title')}
        className="mt-8 inline-flex flex-wrap rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800"
      >
        {(['monthly', 'yearly'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}
            className={clsx(
              'min-h-10 rounded-md px-4 text-sm font-medium transition-colors',
              period === value
                ? 'bg-white text-neutral-900 shadow-card dark:bg-neutral-950 dark:text-white'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
            )}
          >
            {t(`pricing.${value}`)}
          </button>
        ))}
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

function PlanCard({ plan, period }: { plan: Plan; period: Period }) {
  const { t, formatMoney } = useI18n();
  const price = period === 'monthly' ? plan.price_monthly : plan.price_yearly;
  const isTrialPlan = plan.trial_days > 0 && plan.slug === 'starter';
  const lines = [
    t('pricing.users', { count: plan.limits.max_users ?? 0 }),
    t('pricing.trips', { count: plan.limits.max_trips ?? 0 }),
    t('pricing.products', { count: plan.limits.max_products ?? 0 }),
    ...FEATURES.filter((feature) => plan.features[feature]).map((feature) =>
      t(`pricing.${feature}`)
    ),
  ];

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
      <ul className="mt-5 space-y-2.5 text-sm">
        {lines.map((line) => (
          <li key={line} className="flex gap-2.5">
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
              aria-hidden="true"
            />
            {line}
          </li>
        ))}
      </ul>
    </li>
  );
}
