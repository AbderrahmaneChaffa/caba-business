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
