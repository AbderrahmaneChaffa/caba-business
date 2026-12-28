import type { SubscriptionStatus } from './admin';

export const BILLING_CYCLES = ['monthly', 'yearly'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SUBSCRIPTION_PAYMENT_STATUSES = [
  'in_review',
  'awaiting_proof',
  'approved',
  'rejected',
  'cancelled',
] as const;
export type SubscriptionPaymentStatus = (typeof SUBSCRIPTION_PAYMENT_STATUSES)[number];

export interface PlanName {
  id: string;
  slug: string;
  name: string;
}

/** Ce que coûterait une offre aujourd'hui, calculé par l'API. */
export interface PlanQuote {
  /** Commence dès la validation du paiement ; sinon à la suite de la période déjà payée. */
  immediate: boolean;
  starts_at: string;
  ends_at: string;
  price: string;
  credit: string;
  amount: string;
}

export interface OfferedPlan extends PlanName {
  price_monthly: string;
  price_yearly: string;
  currency: string;
  limits: Record<string, number>;
  features: Record<string, boolean>;
  /** Personnes à retirer de l'équipe avant de pouvoir choisir cette offre. */
  excess_users: number;
  /** Absent pour l'offre gratuite : elle ne se paie pas. */
  quotes: Record<BillingCycle, PlanQuote> | null;
}

export interface SubscriptionPayment {
  id: string;
  number: string;
  status: SubscriptionPaymentStatus;
  plan: PlanName;
  from_plan: PlanName | null;
  billing_cycle: BillingCycle;
  price: string;
  credit: string;
  amount: string;
  currency: string;
  reference: string | null;
  paid_on: string | null;
  file_name: string | null;
  mime_type: string | null;
  rejection_reason: string | null;
  period_starts_at: string | null;
  period_ends_at: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export const USAGE_METERS = ['users', 'trips', 'products', 'storage_mb', 'ai_tokens'] as const;

export interface SubscriptionState {
  access: 'full' | 'read_only' | 'closed';
  status: SubscriptionStatus | null;
  plan: (PlanName & { price_monthly: string; price_yearly: string; currency: string }) | null;
  billing_cycle: BillingCycle | null;
  amount: string | null;
  starts_at: string | null;
  ends_at: string | null;
  /** Dernier jour pour régler sans passer en lecture seule. */
  grace_ends_at: string | null;
  paid_until: string | null;
  next: { plan: PlanName; billing_cycle: BillingCycle; starts_at: string; paid: boolean } | null;
  usage: Record<(typeof USAGE_METERS)[number], { used: number; maximum: number | null }>;
  plans: OfferedPlan[];
  /** Demande de paiement ouverte : à régler, en vérification ou refusée. */
  payment: SubscriptionPayment | null;
  transfer: {
    holder: string | null;
    bank: string | null;
    account: string;
    note: string | null;
  } | null;
  support: { support_email: string | null; support_phone: string | null };
}

export interface AdminPayment extends SubscriptionPayment {
  received_amount: string | null;
  reviewed_by: string | null;
  workspace: { id: string; name: string; owner: string | null };
}

export interface AdminRevenue {
  /** Les douze derniers mois, dans l'ordre, sans trou. */
  months: { month: string; total: string; payments: number }[];
  by_plan: { name: string; total: string; payments: number }[];
  total: string;
  waiting: number;
}
