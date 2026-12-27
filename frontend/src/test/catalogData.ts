import type {
  Currency,
  CurrencyExchange,
  ExchangeRate,
  Product,
  Supplier,
  Trip,
  Unit,
} from '../shared/types';

export const unit = (symbol: string, overrides: Partial<Unit> = {}): Unit => ({
  id: `unit-${symbol}`,
  name: symbol,
  symbol,
  type: 'count',
  base_factor: null,
  is_active: true,
  is_shared: true,
  ...overrides,
});
export const UNITS = [
  unit('pcs', { base_factor: '1.00000000' }),
  unit('ctn'),
  unit('dz', { base_factor: '12.00000000' }),
  unit('kg', { type: 'weight', base_factor: '1.00000000' }),
];

export const currency = (code: string, overrides: Partial<Currency> = {}): Currency => ({
  id: `cur-${code}`,
  code,
  name: code,
  symbol: null,
  decimal_places: 2,
  is_base: code === 'DZD',
  is_active: true,
  is_shared: true,
  ...overrides,
});
export const CURRENCIES = [currency('DZD'), currency('EUR'), currency('USD')];

export const rate = (overrides: Partial<ExchangeRate> = {}): ExchangeRate => ({
  id: 'rate-1',
  currency: currency('EUR'),
  rate_type: 'actual',
  rate: '250.00000000',
  rate_date: '2026-12-01',
  source: null,
  notes: null,
  created_by: 'Amina Belkacem',
  created_at: '2026-12-01T10:00:00Z',
  ...overrides,
});

export const supplier = (overrides: Partial<Supplier> = {}): Supplier => ({
  id: 'sup-1',
  code: 'SUP-0001',
  name: 'Yiwu Trading',
  trade_name: null,
  country: 'CN',
  city: 'Yiwu',
  address: null,
  phone: null,
  email: null,
  website: null,
  tax_id: null,
  payment_terms: null,
  preferred_currency_id: 'cur-USD',
  credit_limit: '1500.500000',
  notes: null,
  is_active: true,
  contacts: [],
  ...overrides,
});

export const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'prd-1',
  code: 'PRD-0001',
  barcode: null,
  name: 'Montre',
  name_fr: null,
  name_ar: 'ساعة',
  description: null,
  origin_country: null,
  category_id: null,
  category: null,
  supplier_id: null,
  supplier: null,
  base_unit_id: 'unit-pcs',
  base_unit: unit('pcs', { base_factor: '1.00000000' }),
  purchase_unit_id: 'unit-ctn',
  sale_unit_id: null,
  weight: null,
  volume: null,
  is_active: true,
  packagings: [{ unit_id: 'unit-ctn', unit: unit('ctn'), quantity: '40.000000' }],
  variants: [],
  ...overrides,
});

export const paginated = <T>(items: T[], total = items.length) => ({
  data: items,
  meta: { current_page: 1, last_page: Math.max(1, Math.ceil(total / 25)), per_page: 25, total },
});

export const trip = (overrides: Partial<Trip> = {}): Trip => ({
  id: 'trip-1',
  code: 'TRP-0001',
  name: 'Istanbul',
  description: null,
  status: 'planned',
  next_statuses: ['in_progress', 'cancelled'],
  departure_date: '2026-12-05',
  return_date: '2026-12-12',
  departure_city: 'Alger',
  destination_city: 'Istanbul',
  destination_country: 'TR',
  currency_id: 'cur-EUR',
  currency: currency('EUR'),
  budget_amount: '900000.000000',
  budgets: [
    {
      expense_category_id: 'cat-1',
      category: {
        id: 'cat-1',
        name: 'Transport',
        slug: 'transport-shipping',
        description: null,
        is_active: true,
        is_shared: true,
      },
      budgeted_amount: '80000.000000',
      notes: null,
    },
  ],
  notes: null,
  ...overrides,
});

export const exchange = (overrides: Partial<CurrencyExchange> = {}): CurrencyExchange => ({
  id: 'exc-1',
  code: 'EXC-0001',
  trip_id: null,
  trip: null,
  exchange_date: '2026-12-10',
  paid_currency: currency('DZD'),
  paid_amount: '25000.000000',
  paid_rate: '1.00000000',
  amount_dzd: '25000.000000',
  received_currency: currency('EUR'),
  received_amount: '100.000000',
  effective_rate: '250.00000000',
  official_rate: '240.00000000',
  cost: { amount: '1000.000000', percent: '4.17' },
  provider: null,
  notes: null,
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  ...overrides,
});
