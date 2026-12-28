import type {
  Customer,
  CustomerOption,
  Invoice,
  InvoiceSettings,
  Sale,
  SaleHint,
  SaleItem,
  SalePayment,
  SaleReturn,
  SoldLine,
} from '../shared/types';
import { paymentMethod, product, unit } from './catalogData';

/** Ventes telles que l'API les renvoie : des montres prises dans deux arrivages. */

const DEPOT = { id: 'wh-1', code: 'DEP-0001', name: 'Dépôt principal' };

export const customer = (overrides: Partial<Customer> = {}): Customer => ({
  id: 'cus-1',
  code: 'CLI-0001',
  name: 'Bazar El Baraka',
  phone: '0550 12 34 56',
  email: null,
  address: null,
  city: 'Sétif',
  tax_id: null,
  credit_limit: '50000.000000',
  notes: null,
  is_active: true,
  balance: '30000.000000',
  sales_total: '90000.000000',
  sales_count: 3,
  last_sale_date: '2026-12-20',
  ...overrides,
});

export const customerOption = (overrides: Partial<CustomerOption> = {}): CustomerOption => {
  const { id, code, name, phone, is_active, credit_limit, balance } = customer();
  return { id, code, name, phone, is_active, credit_limit, balance, ...overrides };
};

export const saleItem = (overrides: Partial<SaleItem> = {}): SaleItem => ({
  id: 'line-1',
  product_id: 'prd-1',
  product: product(),
  variant_id: null,
  variant: null,
  unit_id: 'unit-ctn',
  unit: unit('ctn'),
  quantity: '3.000000',
  quantity_base: '120.000000',
  quantity_returned: '0.000000',
  unit_price: '4000.000000',
  price_basis: 'unit',
  discount_percentage: '0.000000',
  discount_amount: '0.000000',
  line_total: '12000.000000',
  price_per_base_unit: '100.000000',
  notes: null,
  unit_cost_dzd: '64.166667',
  total_cost_dzd: '7700.000000',
  gross_profit: '4300.000000',
  margin_percentage: '35.83',
  markup_percentage: '55.84',
  lots: [
    {
      quantity: '100.000000',
      unit_cost_dzd: '62.500000',
      purchase: { id: 'pur-1', code: 'PUR-0001' },
    },
    {
      quantity: '20.000000',
      unit_cost_dzd: '72.500000',
      purchase: { id: 'pur-2', code: 'PUR-0002' },
    },
  ],
  ...overrides,
});

export const salePayment = (overrides: Partial<SalePayment> = {}): SalePayment => ({
  id: 'spay-1',
  type: 'payment',
  payment_date: '2026-12-20',
  method: paymentMethod(),
  amount: '12000.000000',
  reference: null,
  notes: null,
  created_by: 'Amina Belkacem',
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  ...overrides,
});

export const saleReturn = (overrides: Partial<SaleReturn> = {}): SaleReturn => ({
  id: 'ret-1',
  code: 'RET-0001',
  return_date: '2026-12-22',
  reason: 'defective',
  notes: null,
  warehouse: DEPOT,
  amount: '400.000000',
  credit_note: null,
  items: [
    {
      sale_item_id: 'line-1',
      product: product(),
      variant: null,
      quantity: '4.000000',
      restock: false,
      amount: '400.000000',
    },
  ],
  created_by: 'Amina Belkacem',
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  ...overrides,
});

export const sale = (overrides: Partial<Sale> = {}): Sale => ({
  id: 'sale-1',
  code: 'VTE-0001',
  source: 'internal',
  status: 'confirmed',
  next_statuses: ['draft', 'cancelled'],
  is_editable: false,
  payment_status: 'unpaid',
  is_overdue: false,
  customer_id: 'cus-1',
  customer: {
    id: 'cus-1',
    code: 'CLI-0001',
    name: 'Bazar El Baraka',
    phone: '0550 12 34 56',
    email: 'achats@baraka.test',
  },
  warehouse_id: 'wh-1',
  warehouse: DEPOT,
  sale_date: '2026-12-20',
  due_date: null,
  subtotal: '12000.000000',
  discount_amount: '0.000000',
  tax_amount: '0.000000',
  shipping_cost: '0.000000',
  total_amount: '12000.000000',
  returned_amount: '0.000000',
  paid_amount: '0.000000',
  balance_due: '12000.000000',
  invoice: null,
  items: [saleItem()],
  payments: [],
  returns: [],
  revenue: '12000.000000',
  cost_of_goods: '7700.000000',
  gross_profit: '4300.000000',
  margin_percentage: '35.83',
  markup_percentage: '55.84',
  notes: null,
  created_by: 'Amina Belkacem',
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  ...overrides,
});

/** La même vente pour un rôle qui ne voit pas les coûts : l'API n'envoie pas ces champs. */
export function withoutCosts(full: Sale): Sale {
  const hidden = [
    'revenue',
    'cost_of_goods',
    'gross_profit',
    'margin_percentage',
    'markup_percentage',
    'unit_cost_dzd',
    'total_cost_dzd',
    'lots',
  ];
  return JSON.parse(
    JSON.stringify(full, (key, value: unknown) => (hidden.includes(key) ? undefined : value))
  ) as Sale;
}

export const soldLine = (overrides: Partial<SoldLine> = {}): SoldLine => ({
  ...saleItem(),
  sale: {
    id: 'sale-1',
    code: 'VTE-0001',
    sale_date: '2026-12-20',
    customer: { id: 'cus-1', name: 'Bazar El Baraka' },
  },
  ...overrides,
});

export const saleHint = (overrides: Partial<SaleHint> = {}): SaleHint => ({
  track_inventory: true,
  on_hand: '140.000000',
  reserved: '0',
  prices: [],
  last_sale: null,
  last_sale_to_customer: null,
  lots: [
    { quantity: '100.000000', unit_cost_dzd: '62.500000' },
    { quantity: '40.000000', unit_cost_dzd: '72.500000' },
  ],
  ...overrides,
});

export const invoice = (overrides: Partial<Invoice> = {}): Invoice => ({
  id: 'inv-1',
  number: 'FAC-2026-0001',
  kind: 'invoice',
  status: 'issued',
  invoice_date: '2026-12-21',
  sent_at: null,
  language: 'fr',
  total_amount: '12000.000000',
  customer: 'Bazar El Baraka',
  sale: {
    id: 'sale-1',
    code: 'VTE-0001',
    balance_due: '12000.000000',
    payment_status: 'unpaid',
    customer_email: 'achats@baraka.test',
  },
  original: null,
  sent_to: null,
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  created_by: 'Amina Belkacem',
  ...overrides,
});

export const invoiceSettings = (overrides: Partial<InvoiceSettings> = {}): InvoiceSettings => ({
  legal_name: null,
  activity: null,
  address: null,
  city: null,
  phone: null,
  email: null,
  registry: null,
  tax_id: null,
  stats_id: null,
  tax_article: null,
  bank_account: null,
  tax_label: null,
  footer: null,
  language: 'fr',
  invoice_prefix: 'FAC',
  credit_note_prefix: 'AV',
  first_number: 1,
  can_set_first_number: true,
  next_number: 'FAC-2026-0001',
  has_logo: false,
  ...overrides,
});
