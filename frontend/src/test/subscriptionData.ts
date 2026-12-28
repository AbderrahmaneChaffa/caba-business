import type {
  AdminPayment,
  OfferedPlan,
  SubscriptionPayment,
  SubscriptionState,
} from '../shared/types';

export const payment = (overrides: Partial<SubscriptionPayment> = {}): SubscriptionPayment => ({
  id: 'pay-1',
  number: 'ABO-2027-0001',
  status: 'awaiting_proof',
  plan: { id: 'plan-pro', slug: 'pro', name: 'Pro' },
  from_plan: { id: 'plan-starter', slug: 'starter', name: 'Starter' },
  billing_cycle: 'monthly',
  price: '1990.000000',
  credit: '0.000000',
  amount: '1990.000000',
  currency: 'DZD',
  reference: null,
  paid_on: null,
  file_name: null,
  mime_type: null,
  rejection_reason: null,
  period_starts_at: null,
  period_ends_at: null,
  created_at: '2026-12-28T09:00:00Z',
  reviewed_at: null,
  ...overrides,
});

export const adminPayment = (overrides: Partial<AdminPayment> = {}): AdminPayment => ({
  ...payment({ status: 'in_review', file_name: 'virement.jpg', mime_type: 'image/jpeg' }),
  received_amount: null,
  reviewed_by: null,
  workspace: { id: 'ws-9', name: 'Sahara Textile', owner: 'Samia Sahara' },
  ...overrides,
});

const quote = (amount: string, credit = '0.000000') => ({
  immediate: true,
  starts_at: '2026-12-28T09:00:00Z',
  ends_at: '2027-02-06T09:00:00Z',
  price: amount,
  credit,
  amount,
});

const plan = (id: string, name: string, monthly: string, yearly: string): OfferedPlan => ({
  id: `plan-${id}`,
  slug: id,
  name,
  price_monthly: monthly,
  price_yearly: yearly,
  currency: 'DZD',
  limits: { max_users: 3, max_trips: 20, max_products: 500, max_storage_mb: 1000 },
  features: { ai_extraction: true, api_access: true },
  excess_users: 0,
  quotes: Number(monthly) === 0 ? null : { monthly: quote(monthly), yearly: quote(yearly) },
});

export const freePlan = plan('free', 'Free', '0.000000', '0.000000');
export const starterPlan = plan('starter', 'Starter', '990.000000', '9900.000000');
export const proPlan = plan('pro', 'Pro', '1990.000000', '19900.000000');

/** Espace à l'essai de l'offre Starter, il y a dix jours pour choisir. */
export const subscriptionState = (
  overrides: Partial<SubscriptionState> = {}
): SubscriptionState => ({
  access: 'full',
  status: 'trial',
  plan: starterPlan,
  billing_cycle: 'monthly',
  amount: '0.000000',
  starts_at: '2026-12-24T09:00:00Z',
  ends_at: new Date(Date.now() + 9.5 * 86_400_000).toISOString(),
  grace_ends_at: null,
  paid_until: null,
  next: null,
  usage: {
    users: { used: 1, maximum: 3 },
    trips: { used: 20, maximum: 20 },
    products: { used: 12, maximum: 500 },
    storage_mb: { used: 3, maximum: 1000 },
    ai_tokens: { used: 0, maximum: null },
  },
  plans: [freePlan, starterPlan, proPlan],
  payment: null,
  transfer: {
    holder: 'Caba SARL',
    bank: 'Banque de test',
    account: '007 99999 0000000000 00',
    note: 'Comptez deux jours ouvrés.',
  },
  support: { support_email: 'aide@example.test', support_phone: null },
  ...overrides,
});
