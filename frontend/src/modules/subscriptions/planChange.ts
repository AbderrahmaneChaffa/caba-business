import type { BillingCycle, OfferedPlan, SubscriptionState } from '../../shared/types';
import { isNegative, subtract } from '../../shared/utils/decimal';

/**
 * Ce que choisir une offre entraîne : rien (la sienne, ou celle déjà prévue), un paiement, un changement
 * à la fin de la période payée ou de l'essai, ou le passage immédiat à l'offre gratuite.
 */
export type PlanChange = 'current' | 'planned' | 'pay' | 'later' | 'free_later' | 'free_now';

export function planChange(
  { status, plan: current, billing_cycle, next }: SubscriptionState,
  plan: OfferedPlan,
  cycle: BillingCycle
): PlanChange {
  const isFree = plan.quotes === null;
  const isSame = plan.id === current?.id && (isFree || cycle === billing_cycle);
  if (status === 'active' && isSame) return 'current';
  if (next && next.plan.id === plan.id && (isFree || next.billing_cycle === cycle))
    return 'planned';
  if (isFree) return status === 'expired' || status === 'past_due' ? 'free_now' : 'free_later';
  const isCheaper =
    current !== null && !isNegative(subtract(current.price_monthly, plan.price_monthly));
  return status === 'active' && isCheaper ? 'later' : 'pay';
}
