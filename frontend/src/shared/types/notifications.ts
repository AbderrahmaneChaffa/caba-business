/** Événements dont un membre peut être prévenu, selon son rôle. */
export const NOTICE_EVENTS = [
  'expense_submitted',
  'expense_decided',
  'late_customers',
  'late_purchases',
  'low_stock',
  'member_joined',
  'support_requested',
  'subscription',
  'store_status',
  'listing_status',
  'market_order_received',
  'market_order_cancelled',
  'market_claim',
] as const;
export type NoticeEvent = (typeof NOTICE_EVENTS)[number];

interface ExpenseFacts {
  expense_id: string;
  code: string;
  amount: string;
  currency: string;
  /** Qui l'a saisie, ou qui a décidé. */
  by: string;
}
interface AlertFacts {
  count: number;
  /** Apparus depuis la dernière alerte. */
  new: number;
  /** Trois au plus. */
  names: string[];
}

/** Faits enregistrés par l'API ; la phrase se compose à l'affichage, dans la langue du lecteur. */
export interface NoticeFacts {
  expense_submitted: ExpenseFacts;
  expense_decided: ExpenseFacts & {
    decision: 'approved' | 'rejected' | 'cancelled';
    reason: string | null;
  };
  late_customers: AlertFacts & { total: string };
  late_purchases: AlertFacts;
  low_stock: AlertFacts;
  member_joined: { name: string; role: string };
  support_requested: { reason: string };
  subscription: {
    kind:
      | 'trial_ending'
      | 'trial_ended'
      | 'ending'
      | 'past_due'
      | 'payment_approved'
      | 'payment_rejected';
    plan?: string;
    date?: string;
    reason?: string;
  };
  store_status: {
    store: string;
    action: 'approve' | 'send_back' | 'suspend' | 'restore';
    reason: string | null;
  };
  listing_status: {
    listing_id: string;
    title: string;
    action: 'approve' | 'reject' | 'remove' | 'restore';
    reason: string | null;
  };
  market_order_received: { order_id: string; number: string; total: string; count: number };
  market_order_cancelled: {
    order_id: string;
    number: string;
    /** L'acheteur, ou l'absence de réponse. */
    action: 'customer' | 'system';
  };
  market_claim: {
    order_id: string;
    number: string;
    action: 'opened' | 'message' | 'platform' | 'settled' | 'closed';
  };
}

export type Notice = {
  [E in NoticeEvent]: {
    id: string;
    type: E;
    data: NoticeFacts[E];
    read_at: string | null;
    created_at: string;
  };
}[NoticeEvent];

export interface NoticeChoice {
  event: NoticeEvent;
  app: boolean;
  email: boolean;
  /** Faux si l'événement a déjà son propre e-mail. */
  email_possible: boolean;
}
