import { useState } from 'react';
import { clsx } from 'clsx';
import { Link } from 'react-router-dom';
import { subscriptionApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { CycleSwitch } from '../../shared/components/CycleSwitch';
import { Modal } from '../../shared/components/Modal';
import { PlanLines } from '../../shared/components/PlanLines';
import { useAmounts } from '../../shared/hooks/useAmounts';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { BillingCycle, OfferedPlan, SubscriptionState } from '../../shared/types';
import { isZero } from '../../shared/utils/decimal';
import { planChange, type PlanChange } from './planChange';
import { useSubscriptionAction } from './useSubscriptionAction';

interface PlansProps {
  state: SubscriptionState;
  canManage: boolean;
}

/** Offres proposées, avec ce que chacune changerait aujourd'hui. */
export function Plans({ state, canManage }: PlansProps) {
  const { t } = useI18n();
  const [cycle, setCycle] = useState<BillingCycle>(state.billing_cycle ?? 'monthly');
  const [chosen, setChosen] = useState<OfferedPlan | null>(null);

  return (
    <section aria-labelledby="plans-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plans-title" className="text-lg font-semibold">
          {t('subscription.plans')}
        </h2>
        <CycleSwitch value={cycle} label={t('subscription.cycle')} onChange={setCycle} />
      </div>
      {!canManage && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t('subscription.ownerOnly')}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {state.plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            cycle={cycle}
            change={planChange(state, plan, cycle)}
            canManage={canManage}
            onChoose={() => setChosen(plan)}
          />
        ))}
      </ul>
      {chosen && (
        <ConfirmPlan
          plan={chosen}
          cycle={cycle}
          change={planChange(state, chosen, cycle)}
          state={state}
          onClose={() => setChosen(null)}
        />
      )}
    </section>
  );
}

function PlanCard({
  plan,
  cycle,
  change,
  canManage,
  onChoose,
}: {
  plan: OfferedPlan;
  cycle: BillingCycle;
  change: PlanChange;
  canManage: boolean;
  onChoose: () => void;
}) {
  const { t } = useI18n();
  const { amount } = useAmounts();
  const price = cycle === 'yearly' ? plan.price_yearly : plan.price_monthly;
  const isFree = plan.quotes === null;

  return (
    <li
      className={clsx(
        'card flex flex-col p-5',
        change === 'current' && 'border-teal-600 dark:border-teal-400'
      )}
    >
      <h3 className="font-semibold">{plan.name}</h3>
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">
        {isFree ? t('pricing.free') : <bdi>{amount(price, plan.currency)}</bdi>}
      </p>
      <p className="mb-5 min-h-5 text-sm text-neutral-500 dark:text-neutral-400">
        {!isFree && t(cycle === 'monthly' ? 'pricing.perMonth' : 'pricing.perYear')}
      </p>
      <PlanLines limits={plan.limits} features={plan.features} />
      <div className="mt-auto pt-6">
        {change === 'current' ? (
          <p className="text-sm font-medium text-teal-800 dark:text-teal-300">
            {t('subscription.yourPlan')}
          </p>
        ) : change === 'planned' ? (
          <p className="text-sm font-medium">{t('subscription.planned')}</p>
        ) : (
          canManage &&
          (plan.excess_users > 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t('subscription.tooSmall', { count: plan.excess_users })}{' '}
              <Link to="/team" className="underline underline-offset-2">
                {t('module.team')}
              </Link>
            </p>
          ) : (
            <Button fullWidth variant={change === 'pay' ? 'primary' : 'outline'} onClick={onChoose}>
              {t(`subscription.action.${change}`)}
              <span className="sr-only"> {plan.name}</span>
            </Button>
          ))
        )}
      </div>
    </li>
  );
}

/** Dit avant de valider ce qui sera payé, ce qui est déduit et à partir de quand. */
function ConfirmPlan({
  plan,
  cycle,
  change,
  state,
  onClose,
}: {
  plan: OfferedPlan;
  cycle: BillingCycle;
  change: PlanChange;
  state: SubscriptionState;
  onClose: () => void;
}) {
  const { t, formatDate } = useI18n();
  const { amount } = useAmounts();
  const workspaceId = useWorkspaceId();
  const { run, isBusy } = useSubscriptionAction();
  const quote = plan.quotes?.[cycle];
  const choice = { plan_id: plan.id, billing_cycle: cycle };
  const day = (instant: string) => formatDate(instant, { dateStyle: 'long' });
  const isPaying = change === 'pay' && quote;
  const nothingToPay = isPaying && isZero(quote.amount);
  const end = state.paid_until ?? state.ends_at;

  const confirm = async () => {
    const isDone = isPaying
      ? await run(
          () => subscriptionApi.upgrade(workspaceId, choice),
          t(nothingToPay ? 'subscription.changed' : 'subscription.paymentReady')
        )
      : await run(
          () => subscriptionApi.downgrade(workspaceId, choice),
          t(change === 'free_now' ? 'subscription.changed' : 'subscription.changePlanned')
        );
    if (isDone) onClose();
  };

  return (
    <Modal title={t('subscription.plan', { plan: plan.name })} onClose={onClose}>
      <div className="space-y-5">
        {isPaying ? (
          <>
            <dl className="space-y-2">
              <Line label={t(`admin.cycle.${cycle}`)}>{amount(quote.price, plan.currency)}</Line>
              {!isZero(quote.credit) && (
                <Line label={t('subscription.credit')}>
                  {amount(`-${quote.credit}`, plan.currency)}
                </Line>
              )}
              <div className="border-t border-neutral-200 pt-2 dark:border-neutral-800">
                <Line label={t('subscription.toPay')} strong>
                  {amount(quote.amount, plan.currency)}
                </Line>
              </div>
            </dl>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              {t(
                nothingToPay
                  ? 'subscription.creditCovers'
                  : quote.immediate
                    ? 'subscription.startsOnApproval'
                    : 'subscription.startsAfter',
                { date: day(nothingToPay ? quote.ends_at : quote.starts_at) }
              )}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              {change === 'free_now'
                ? t('subscription.freeNow')
                : t(change === 'later' ? 'subscription.changeLater' : 'subscription.freeLater', {
                    plan: plan.name,
                    date: end ? day(end) : '',
                  })}
            </p>
            <Alert tone="info">{t('subscription.dataKept')}</Alert>
          </>
        )}
        <Button fullWidth loading={isBusy} onClick={() => void confirm()}>
          {t(isPaying && !nothingToPay ? 'subscription.preparePayment' : 'common.confirm')}
        </Button>
      </div>
    </Modal>
  );
}

function Line({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: string;
}) {
  return (
    <div className={clsx('flex items-baseline justify-between gap-4', strong && 'font-semibold')}>
      <dt>{label}</dt>
      <dd className="tabular-nums">
        <bdi>{children}</bdi>
      </dd>
    </div>
  );
}
