/** Référentiels, tels que l'API les renvoie. Quantités, taux et montants sont des textes décimaux. */

export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface Currency {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  decimal_places: number;
  is_base: boolean;
  is_active: boolean;
  /** Fournie à tous les espaces, donc non modifiable. */
  is_shared: boolean;
}

export const UNIT_TYPES = ['count', 'weight', 'volume', 'length', 'area'] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

export interface Unit {
  id: string;
  name: string;
  symbol: string;
  type: UnitType;
  /** Rapport à l'unité de référence du type. Null : le contenu dépend du produit (carton). */
  base_factor: string | null;
  is_active: boolean;
  is_shared: boolean;
}

export interface ProductCategory {
  id: string;
  name: string;
  description: string | null;
  products_count?: number;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  is_shared: boolean;
}

export const MANUAL_RATE_TYPES = ['actual', 'official', 'custom'] as const;
export type RateType = (typeof MANUAL_RATE_TYPES)[number] | 'transaction';

export interface ExchangeRate {
  id: string;
  currency?: Currency;
  rate_type: RateType;
  rate: string;
  rate_date: string;
  source: string | null;
  /** Tiré d'une opération de change : il ne se supprime pas seul. */
  from_operation?: boolean;
  trip?: TripReference | null;
  notes: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface CurrentRate {
  currency: Currency;
  rate: ExchangeRate | null;
  official: ExchangeRate | null;
  gap_percent: string | null;
}

export interface Conversion {
  amount: string;
  from: string;
  to: string;
  date: string;
  result: string;
  rate: string;
  from_rate: ExchangeRate | null;
  to_rate: ExchangeRate | null;
}

export interface SupplierContact {
  id: string;
  name: string;
  position: string | null;
  phone: string | null;
  mobile: string | null;
  whatsapp: string | null;
  email: string | null;
  is_primary: boolean;
  notes: string | null;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  trade_name: string | null;
  country: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_id: string | null;
  payment_terms: string | null;
  preferred_currency_id: string | null;
  preferred_currency?: Currency | null;
  credit_limit: string | null;
  notes: string | null;
  is_active: boolean;
  contacts: SupplierContact[];
}

/** Fournisseur dans une liste déroulante. */
export type SupplierOption = Pick<Supplier, 'id' | 'code' | 'name' | 'is_active'>;

export interface ProductPackaging {
  unit_id: string;
  unit: Unit;
  /** Contenu, dans l'unité de base du produit. */
  quantity: string;
}

export interface ProductVariant {
  id: string;
  code: string;
  barcode: string | null;
  name: string;
  is_active: boolean;
}

export interface Product {
  id: string;
  code: string;
  barcode: string | null;
  name: string;
  name_fr: string | null;
  name_ar: string | null;
  description: string | null;
  origin_country: string | null;
  category_id: string | null;
  category?: ProductCategory | null;
  supplier_id: string | null;
  supplier?: SupplierOption | null;
  base_unit_id: string;
  base_unit: Unit;
  purchase_unit_id: string | null;
  sale_unit_id: string | null;
  weight: string | null;
  volume: string | null;
  is_active: boolean;
  packagings: ProductPackaging[];
  /** Absentes des listes. */
  variants?: ProductVariant[];
}

export interface PurchasePrices {
  total: string;
  per_unit: string;
  per_base_unit: string;
}

export interface CostPreview {
  quantity: string;
  base_quantity: string;
  currency: string;
  prices: PurchasePrices;
  base_currency: string;
  /** Null si aucun taux n'est connu à cette date. */
  prices_in_base: PurchasePrices | null;
  rate: ExchangeRate | null;
}

export const TRIP_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export type TripReference = Pick<Trip, 'id' | 'code' | 'name'>;
/** Voyage dans une liste déroulante. */
export type TripOption = Pick<Trip, 'id' | 'code' | 'name' | 'status' | 'currency_id'>;

export interface TripBudget {
  expense_category_id: string;
  category: ExpenseCategory;
  budgeted_amount: string;
  notes: string | null;
}

export interface Trip {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: TripStatus;
  next_statuses: TripStatus[];
  departure_date: string | null;
  return_date: string | null;
  departure_city: string | null;
  destination_city: string | null;
  destination_country: string | null;
  currency_id: string;
  currency?: Currency;
  /** En dinars, comme tout le budget. */
  budget_amount: string;
  /** Absent des listes. */
  budgets?: TripBudget[];
  notes: string | null;
  created_by?: string | null;
}

/** Écart avec le taux officiel, en dinars et en pourcentage. */
export interface ExchangeCost {
  amount: string;
  percent: string;
}

export interface CurrencyExchange {
  id: string;
  code: string;
  trip_id: string | null;
  trip?: TripReference | null;
  exchange_date: string;
  paid_currency: Currency;
  paid_amount: string;
  paid_rate: string;
  amount_dzd: string;
  received_currency: Currency;
  received_amount: string;
  effective_rate: string;
  official_rate: string | null;
  cost: ExchangeCost | null;
  provider: string | null;
  notes: string | null;
  created_by?: string | null;
  cancelled_at: string | null;
  cancelled_by?: string | null;
  cancel_reason: string | null;
}

export interface ExchangeSummary {
  currency: string;
  currency_id: string;
  operations: number;
  received_amount: string;
  amount_dzd: string;
  average_rate: string;
  cost: ExchangeCost | null;
  without_official: number;
}

export interface RateSuggestion {
  rate: string | null;
  origin: 'base' | 'trip_exchanges' | 'trip_rate' | 'workspace' | null;
  official_rate: string | null;
}

export const DOCUMENT_TYPES = [
  'invoice',
  'receipt',
  'shipping',
  'customs',
  'label',
  'other',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export interface AttachedDocument {
  id: string;
  type: DocumentType;
  file_name: string;
  mime_type: string;
  file_size: number;
  notes: string | null;
  uploaded_by: string | null;
  created_at: string;
}
