import type { ExpenseCategory, Product, ProductVariant, TripStatus, Unit } from './catalog';
import type { Margin } from './sales';

/** Prix de vente et rentabilité, en dinars. Ces réponses montrent toutes les coûts de revient. */

export const PRICE_ROUNDINGS = ['nearest_50', 'nearest_10', 'nearest_100', 'none'] as const;
export type PriceRounding = (typeof PRICE_ROUNDINGS)[number];

export interface PriceSettings {
  target_margin: string;
  rounding: PriceRounding;
}

export const PRICE_STATES = ['review', 'loss', 'low', 'missing'] as const;
type Names = Pick<Product, 'id' | 'code' | 'name' | 'name_fr' | 'name_ar'>;

/** Prix décidé par l'entreprise, pour une unité de vente. */
export interface DecidedPrice {
  unit_id: string;
  price: string;
}

export interface PricedArticle {
  product: Names;
  variant: Pick<ProductVariant, 'id' | 'code' | 'name'> | null;
  /** Au prix le plus bas à la pièce, comparé à la marge visée. */
  state: 'loss' | 'low' | 'missing' | 'ok';
  unit_cost_dzd: string | null;
  is_estimated: boolean;
  stock_quantity: string;
  prices: (DecidedPrice & { symbol: string })[];
  margin_percentage: string | null;
}

export const COST_BASES = ['latest', 'average', 'custom'] as const;
export type CostBasis = (typeof COST_BASES)[number];

export interface PriceAdvice {
  product: Product;
  variant_id: string | null;
  costs: {
    latest: {
      unit_cost_dzd: string;
      is_estimated: boolean;
      on: string;
      purchase: { id: string; code: string };
    } | null;
    average: { unit_cost_dzd: string; quantity: string } | null;
  };
  basis: CostBasis;
  /** Null : aucun arrivage connu, le coût est à saisir. */
  unit_cost_dzd: string | null;
  margin: string;
  rounding: PriceRounding;
  settings: PriceSettings;
  units: (Partial<Margin> & {
    unit_id: string;
    /** Pièces dans cette unité. */
    factor: string;
    price: string | null;
    set_at: string | null;
    set_by: string | null;
  })[];
  tiers: {
    margin: string;
    is_target: boolean;
    prices: (Margin & { unit_id: string; exact: string; price: string })[];
  }[];
  history: {
    id: string;
    unit: Pick<Unit, 'id' | 'symbol'>;
    price: string;
    unit_cost_dzd: string | null;
    target_margin: string | null;
    created_at: string;
    /** Null : prix en vigueur. */
    ended_at: string | null;
    created_by: string | null;
  }[];
}

export interface ProfitResult extends Margin {
  /** Retours déduits, à leur date. */
  revenue: string;
  cost_of_goods: string;
  /** Dépenses arrivées après la vente, sur des pièces déjà vendues. */
  late_costs: string;
  stock_losses: string;
  /** Dépenses qu'aucun produit ne porte. */
  other_expenses: string;
  net_profit: string;
  net_margin_percentage: string | null;
  collected: string;
  refunded: string;
  paid_purchases: string;
  paid_expenses: string;
  cash_flow: string;
}

export interface ProfitOverview {
  from: string;
  to: string;
  total: ProfitResult;
  months: (ProfitResult & { month: string })[];
  other_expenses_by_category: {
    category: Pick<ExpenseCategory, 'id' | 'name' | 'slug' | 'is_shared'>;
    amount: string;
  }[];
}

export interface ProductProfit extends Margin {
  product: Names & { base_unit: Pick<Unit, 'symbol' | 'type'> };
  quantity: string;
  revenue: string;
  cost: string;
  late_costs: string;
}

export interface TripProfit extends Margin {
  trip: {
    id: string;
    code: string;
    name: string;
    status: TripStatus;
    departure_date: string | null;
    return_date: string | null;
  };
  purchase_costs: string;
  direct_expenses: string;
  shared_expenses: string;
  total_cost: string;
  sold_quantity: string;
  revenue: string;
  cost_of_goods: string;
  late_costs: string;
  /** Ventes moins tout ce que le voyage a coûté : négatif tant qu'il n'est pas remboursé. */
  net_result: string;
  recovered_percentage: string | null;
  remaining_quantity: string;
  remaining_value: string;
  /** Ce qui reste à vendre, au prix décidé. */
  expected_revenue: string;
  unpriced_quantity: string;
  expected_result: string;
}
