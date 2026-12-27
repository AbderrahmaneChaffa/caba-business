import type {
  PriceAdvice,
  PricedArticle,
  ProductProfit,
  ProfitOverview,
  ProfitResult,
  TripProfit,
} from '../shared/types';
import { marginOf } from '../modules/sales/saleMath';
import { product, unit } from './catalogData';

/** Rentabilité telle que l'API la renvoie : les montres du scénario de référence, à 365,625 DA. */

export const profitResult = (overrides: Partial<ProfitResult> = {}): ProfitResult => ({
  revenue: '89950.000000',
  cost_of_goods: '65446.875000',
  ...marginOf('89950', '65446.875'),
  late_costs: '0.000000',
  stock_losses: '1096.875000',
  other_expenses: '2500.000000',
  net_profit: '20906.250000',
  net_margin_percentage: '23.242079',
  collected: '61950.000000',
  refunded: '2000.000000',
  paid_purchases: '25000.000000',
  paid_expenses: '123750.000000',
  cash_flow: '-88800.000000',
  ...overrides,
});

export const profitOverview = (overrides: Partial<ProfitOverview> = {}): ProfitOverview => ({
  from: '2026-01-01',
  to: '2026-12-27',
  total: profitResult(),
  months: [
    {
      month: '2026-11',
      ...profitResult({
        revenue: '0.000000',
        gross_profit: '0.000000',
        net_profit: '-2500.000000',
      }),
    },
    { month: '2026-12', ...profitResult({ net_profit: '23406.250000' }) },
  ],
  other_expenses_by_category: [
    {
      category: {
        id: 'cat-office',
        name: 'Office',
        slug: 'office-administrative',
        is_shared: true,
      },
      amount: '2500.000000',
    },
  ],
  ...overrides,
});

export const emptyResult = Object.fromEntries(
  Object.keys(profitResult()).map((name) => [name, name.endsWith('percentage') ? null : '0.000000'])
) as unknown as ProfitResult;

export const tripProfit = (overrides: Partial<TripProfit> = {}): TripProfit => ({
  trip: {
    id: 'trip-1',
    code: 'TRP-0001',
    name: 'Istanbul',
    status: 'completed',
    departure_date: '2026-12-05',
    return_date: '2026-12-12',
  },
  purchase_costs: '25000.000000',
  direct_expenses: '0.000000',
  shared_expenses: '121250.000000',
  total_cost: '146250.000000',
  sold_quantity: '179.000000',
  revenue: '89950.000000',
  cost_of_goods: '65446.875000',
  late_costs: '0.000000',
  ...marginOf('89950', '65446.875'),
  net_result: '-56300.000000',
  recovered_percentage: '61.504274',
  remaining_quantity: '218.000000',
  remaining_value: '79706.250000',
  expected_revenue: '113905.000000',
  unpriced_quantity: '0.000000',
  expected_result: '57605.000000',
  ...overrides,
});

export const productProfit = (overrides: Partial<ProductProfit> = {}): ProductProfit => ({
  product: {
    id: 'prd-1',
    code: 'PRD-0001',
    name: 'Montre',
    name_fr: null,
    name_ar: 'ساعة',
    base_unit: unit('pcs'),
  },
  quantity: '179.000000',
  revenue: '89950.000000',
  cost: '65446.875000',
  late_costs: '1000.000000',
  ...marginOf('89950', '66446.875'),
  ...overrides,
});

export const pricedArticle = (overrides: Partial<PricedArticle> = {}): PricedArticle => ({
  product: { id: 'prd-1', code: 'PRD-0001', name: 'Montre', name_fr: null, name_ar: 'ساعة' },
  variant: null,
  state: 'ok',
  unit_cost_dzd: '365.625000',
  is_estimated: false,
  stock_quantity: '218.000000',
  prices: [
    { unit_id: 'unit-pcs', symbol: 'pcs', price: '550.000000' },
    { unit_id: 'unit-ctn', symbol: 'ctn', price: '20900.000000' },
  ],
  margin_percentage: '30.023923',
  ...overrides,
});

const tier = (margin: string, piece: string, carton: string, is_target = false) => ({
  margin,
  is_target,
  prices: [
    { unit_id: 'unit-pcs', exact: piece, price: piece, ...marginOf(piece, '365.625') },
    { unit_id: 'unit-ctn', exact: carton, price: carton, ...marginOf(carton, '14625') },
  ],
});

export const priceAdvice = (overrides: Partial<PriceAdvice> = {}): PriceAdvice => ({
  product: product(),
  variant_id: null,
  costs: {
    latest: {
      unit_cost_dzd: '365.625000',
      is_estimated: false,
      on: '2026-12-07',
      purchase: { id: 'pur-1', code: 'PUR-0001' },
    },
    average: { unit_cost_dzd: '380.000000', quantity: '218.000000' },
  },
  basis: 'latest',
  unit_cost_dzd: '365.625000',
  margin: '30',
  rounding: 'nearest_50',
  settings: { target_margin: '30', rounding: 'nearest_50' },
  units: [
    { unit_id: 'unit-pcs', factor: '1', price: null, set_at: null, set_by: null },
    { unit_id: 'unit-ctn', factor: '40.000000', price: null, set_at: null, set_by: null },
  ],
  tiers: [tier('20', '500.000000', '18300.000000'), tier('30', '550.000000', '20900.000000', true)],
  history: [],
  ...overrides,
});
