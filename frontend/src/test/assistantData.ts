import type {
  AssistantStatus,
  DraftLine,
  ExpenseDraft,
  Heard,
  PurchaseDraft,
  SaleDraft,
} from '../shared/types';
import { product } from './catalogData';

/** Réponses de l'assistant, telles que l'API les renvoie. */

export const heard = (overrides: Partial<Heard> = {}): Heard => ({
  heard: null,
  match: null,
  candidates: [],
  ...overrides,
});

export const assistantStatus = (overrides: Partial<AssistantStatus> = {}): AssistantStatus => ({
  state: 'available',
  provider: 'NVIDIA',
  features: { text: true, voice: true, document: true },
  used: 12_000,
  maximum: 200_000,
  ...overrides,
});

export const draftLine = (overrides: Partial<DraftLine> = {}): DraftLine => ({
  heard: 'montres',
  candidates: [],
  product: product(),
  variant_id: null,
  unit_id: 'unit-ctn',
  pieces_per_unit: null,
  quantity: '10',
  unit_price: '2.5',
  price_basis: 'base',
  ...overrides,
});

const CHARGES = { discount_amount: null, shipping_cost: null, tax_amount: null };

export const purchaseDraft = (overrides: Partial<PurchaseDraft> = {}): PurchaseDraft => ({
  supplier: heard({ heard: 'yiwu', match: { id: 'sup-1', name: 'Yiwu Trading' } }),
  trip: heard(),
  order_date: '2026-12-20',
  expected_date: null,
  currency_id: 'cur-EUR',
  exchange_rate: '251',
  supplier_invoice_number: 'F-77',
  items: [draftLine()],
  ...CHARGES,
  shipping_cost: '12',
  ...overrides,
});

export const expenseDraft = (overrides: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  expense_category_id: 'cat-freight',
  expense_date: '2026-12-19',
  amount: '45',
  currency_id: 'cur-EUR',
  exchange_rate: null,
  vendor: 'Taksi Yılmaz',
  vendor_invoice_number: null,
  trip: heard(),
  ...overrides,
});

export const saleDraft = (overrides: Partial<SaleDraft> = {}): SaleDraft => ({
  customer: heard(),
  sale_date: null,
  due_date: null,
  items: [
    draftLine({ unit_id: 'unit-pcs', quantity: '5', unit_price: '2500', price_basis: 'unit' }),
  ],
  ...CHARGES,
  received: null,
  received_amount: null,
  ...overrides,
});
