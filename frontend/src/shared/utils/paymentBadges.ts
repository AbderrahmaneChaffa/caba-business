import type { SubscriptionPaymentStatus } from '../types';

export const PAYMENT_BADGES: Record<SubscriptionPaymentStatus, string> = {
  in_review: 'badge-warning',
  awaiting_proof: 'badge-primary',
  approved: 'badge-success',
  rejected: 'badge-destructive',
  cancelled: 'badge-secondary',
};
