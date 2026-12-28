import type { Locale } from '../i18n/I18nProvider';
import type { SalePaymentStatus } from './sales';

export type InvoiceKind = 'invoice' | 'credit_note';

/** Rappel d'une facture ou d'un avoir en vigueur, sur la vente ou le retour concerné. */
export interface InvoiceRef {
  id: string;
  number: string;
  invoice_date: string;
  sent_at: string | null;
}

export interface Invoice extends InvoiceRef {
  kind: InvoiceKind;
  status: 'issued' | 'cancelled';
  language: Locale;
  total_amount: string;
  /** Nom imprimé sur la facture, même si le client a changé de nom depuis. */
  customer: string | null;
  sale: {
    id: string;
    code: string;
    balance_due: string;
    payment_status: SalePaymentStatus | null;
    customer_email: string | null;
  };
  /** Facture que corrige un avoir. */
  original: { id: string; number: string } | null;
  sent_to: string | null;
  cancelled_at: string | null;
  cancelled_by?: string | null;
  cancel_reason: string | null;
  created_by?: string | null;
}

/** Mentions imprimées telles quelles ; une mention vide n'apparaît pas. */
export const INVOICE_IDENTITY = [
  'legal_name',
  'activity',
  'address',
  'city',
  'phone',
  'email',
  'registry',
  'tax_id',
  'stats_id',
  'tax_article',
  'bank_account',
] as const;

export type InvoiceIdentity = Record<(typeof INVOICE_IDENTITY)[number], string | null>;

export interface InvoiceSettings extends InvoiceIdentity {
  tax_label: string | null;
  footer: string | null;
  language: Locale;
  invoice_prefix: string;
  credit_note_prefix: string;
  first_number: number;
  /** Faux dès la première facture de l'année : les numéros se suivent. */
  can_set_first_number: boolean;
  next_number: string;
  has_logo: boolean;
}

export const RECEIVABLE_AGES = ['not_due', 'days_30', 'days_60', 'days_90', 'older'] as const;
export type ReceivableAmounts = Record<'total' | (typeof RECEIVABLE_AGES)[number], string>;

/** Ce que doit un client, selon le retard de chaque vente. */
export interface Receivable extends ReceivableAmounts {
  customer: {
    id: string;
    code: string;
    name: string;
    phone: string | null;
    email: string | null;
  };
  sales_count: number;
  oldest_on: string;
}
