import { subscriptionApi } from '../../services/api';
import { Button } from '../../shared/components/Button';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { SubscriptionState } from '../../shared/types';
import { daysUntil } from '../../shared/utils/daysUntil';
import { useSubscriptionAction } from './useSubscriptionAction';

interface CurrentPlanProps {
  state: SubscriptionState;
  canManage: boolean;
}

/** Offre en cours, jusqu'à quand, et la suite prévue. */
export function CurrentPlan({ state, canManage }: CurrentPlanProps) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const workspaceId = useWorkspaceId();
  const { run, isBusy } = useSubscriptionAction();
  const { status, plan, ends_at, paid_until, grace_ends_at, next, payment } = state;
  if (!plan || !status) return null;

  const day = (instant: string) => formatDate(instant, { dateStyle: 'long' });
  const isLate = ends_at !== null && new Date(ends_at) < new Date();
  const isPaid = status === 'active' && ends_at !== null;
  const canRenew = canManage && !payment && isPaid && !next?.paid;

  const situation = () => {
    if (status === 'trial' && ends_at)
      return t('subscription.trialUntil', { date: day(ends_at), days: daysUntil(ends_at) });
    if (status === 'expired') return t('access.trialEnded');
    if (status === 'past_due') return t('access.unpaid');
    if (isPaid && isLate && grace_ends_at) return t('access.grace', { date: day(grace_ends_at) });
    if (isPaid) return t('subscription.paidUntil', { date: day(paid_until ?? ends_at) });
    return t('subscription.freeForever');
  };

  return (
    <section aria-labelledby="current-plan" className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="current-plan" className="text-xl font-semibold">
            {t('subscription.plan', { plan: plan.name })}
          </h2>
          <p className="mt-1 text-neutral-700 dark:text-neutral-300">{situation()}</p>
          {isPaid && state.amount && state.billing_cycle && (
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              <bdi>{amount(state.amount, plan.currency)}</bdi>{' '}
              {t(state.billing_cycle === 'yearly' ? 'pricing.perYear' : 'pricing.perMonth')}
            </p>
          )}
        </div>
        {canRenew && (
          <Button
            loading={isBusy}
            onClick={() =>
              void run(() => subscriptionApi.renew(workspaceId), t('subscription.paymentReady'))
            }
          >
            {t('subscription.renew')}
          </Button>
        )}
      </div>
      {next && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-neutral-100 px-4 py-3 text-sm dark:bg-neutral-800">
          <p className="min-w-0 flex-1 basis-56">
            {t(next.paid ? 'subscription.nextPaid' : 'subscription.nextUnpaid', {
              plan: next.plan.name,
              label: t(`admin.cycle.${next.billing_cycle}`),
              date: day(next.starts_at),
            })}
          </p>
          {canManage && !(next.paid && paid_until && paid_until > next.starts_at) && (
            <Button
              size="sm"
              variant="outline"
              loading={isBusy}
              onClick={() =>
                void run(
                  () => subscriptionApi.reactivate(workspaceId),
                  t('subscription.changeDropped')
                )
              }
            >
              {t('subscription.dropChange')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
