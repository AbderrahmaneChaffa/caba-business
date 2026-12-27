/** Référentiels, tels que l'API les renvoie. Quantités, taux et montants sont des textes décimaux. */

export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
  /** Totaux en dinars des lignes que désignent les filtres, selon la liste. */
  totals?: { count?: number; owing?: number } & Partial<
    Record<
      | 'total_amount_dzd'
      | 'balance_due_dzd'
      | 'total_dzd'
      | 'pending_dzd'
      | 'unallocated_dzd'
      | 'total_amount'
      | 'balance_due'
      | 'balance'
      | 'gross_profit',
      string
    >
  >;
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
  /** Répartition habituelle ; « direct » ou une méthode de dépense. */
  allocation_type?: string;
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
export type SupplierOption = Pick<Supplier, 'id' | 'code' | 'name' | 'is_active'> & {
  /** Absente hors des listes déroulantes. */
  preferred_currency_id?: string | null;
};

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

export const COSTING_METHODS = ['FIFO', 'WAC'] as const;
export type CostingMethod = (typeof COSTING_METHODS)[number];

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
  costing_method: CostingMethod;
  /** Faux pour un service ou un emballage : il se reçoit sans entrer en stock. */
  track_inventory: boolean;
  /** Quantité à partir de laquelle il faut racheter ; zéro : aucune alerte. */
  min_stock_level: string;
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

/** Bilan d'un voyage, en dinars. Brouillons et annulations n'y comptent pas. */
export interface TripSummary {
  budget_dzd: string;
  purchases: { count: number; total_dzd: string; balance_due_dzd: string };
  /** Approuvées seulement, sauf « pending_dzd ». */
  expenses: {
    count: number;
    total_dzd: string;
    pending_dzd: string;
    unallocated_dzd: string;
    by_category: { expense_category_id: string; total_dzd: string }[];
  };
  spent_dzd: string;
  remaining_dzd: string;
  /** Null sans budget. */
  used_percent: string | null;
}

export const PAYMENT_METHOD_TYPES = ['cash', 'bank_transfer', 'card', 'mobile', 'other'] as const;

export interface PaymentMethod {
  id: string;
  name: string;
  type: (typeof PAYMENT_METHOD_TYPES)[number];
  is_active: boolean;
  is_shared: boolean;
}

export const PURCHASE_STATUSES = ['draft', 'ordered', 'partial', 'received', 'cancelled'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
/** Le prix saisi vaut pour une unité achetée (carton), une unité de base (pièce) ou toute la ligne. */
export const PRICE_BASES = ['unit', 'base', 'total'] as const;
export type PriceBasis = (typeof PRICE_BASES)[number];

export interface PurchaseItem {
  id: string;
  product_id: string;
  product?: Product;
  variant_id: string | null;
  variant?: Pick<ProductVariant, 'id' | 'code' | 'name'> | null;
  unit_id: string;
  unit: Unit;
  quantity: string;
  quantity_base: string;
  /** Arrivées en stock, et jamais arrivées, dans l'unité de base. */
  quantity_received: string;
  quantity_missing: string;
  unit_price: string;
  price_basis: PriceBasis;
  discount_percentage: string;
  discount_amount: string;
  /** Net de la remise de ligne, dans la devise de l'achat. */
  line_total: string;
  /** Part de la remise globale et des frais du fournisseur. */
  charges_share: string;
  line_total_dzd: string;
  cost_per_base_unit: string;
  cost_per_base_unit_dzd: string;
  /** Dépenses comprises. Absent pour un rôle qui ne voit pas les coûts de revient. */
  landed_cost_per_unit_dzd?: string | null;
  notes: string | null;
}

export interface PurchasePayment {
  id: string;
  payment_date: string;
  method: PaymentMethod;
  currency: Currency;
  amount: string;
  exchange_rate: string;
  amount_dzd: string;
  /** Montant déduit de l'achat, dans la devise de celui-ci. */
  settled_amount: string;
  reference: string | null;
  notes: string | null;
  created_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
}

export interface PurchaseReference {
  id: string;
  code: string;
  order_date: string;
  exchange_rate: string;
  supplier: { id: string; name: string };
  currency: string;
}

export interface Purchase {
  id: string;
  code: string;
  status: PurchaseStatus;
  next_statuses: PurchaseStatus[];
  is_editable: boolean;
  payment_status: PaymentStatus;
  trip_id: string | null;
  trip?: TripReference | null;
  supplier_id: string;
  supplier: Pick<Supplier, 'id' | 'code' | 'name'>;
  supplier_invoice_number: string | null;
  order_date: string;
  expected_date: string | null;
  received_date: string | null;
  currency_id: string;
  currency: Currency;
  /** Recopié à l'enregistrement : il ne suit plus les taux saisis ensuite. */
  exchange_rate: string;
  rate_origin: 'base' | 'trip_exchanges' | 'trip_rate' | 'workspace' | 'manual';
  subtotal: string;
  discount_amount: string;
  tax_amount: string;
  shipping_cost: string;
  other_charges: string;
  total_amount: string;
  total_amount_dzd: string;
  paid_amount: string;
  paid_amount_dzd: string;
  balance_due: string;
  balance_due_dzd: string;
  exchange_gap_dzd: string;
  /** Absents des listes. */
  items?: PurchaseItem[];
  payments?: PurchasePayment[];
  notes: string | null;
  created_by?: string | null;
  cancelled_at: string | null;
  cancelled_by?: string | null;
  cancel_reason: string | null;
}

export const EXPENSE_STATUSES = ['submitted', 'approved', 'rejected', 'cancelled'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const ALLOCATION_METHODS = [
  'proportional_value',
  'proportional_quantity',
  'proportional_weight',
  'proportional_volume',
  'manual',
  'none',
] as const;
export type AllocationMethod = (typeof ALLOCATION_METHODS)[number];

/** Pourquoi une dépense approuvée n'est pas encore répartie. */
export type AllocationIssue =
  'no_purchase' | 'missing_weight' | 'missing_volume' | 'manual_outdated';

/** Ligne d'achat qui porte une part de dépense. */
export interface AllocationLine {
  purchase_item_id: string;
  purchase: { id: string; code: string };
  product: Pick<Product, 'id' | 'name' | 'name_fr' | 'name_ar'>;
  variant: string | null;
  quantity_base: string;
  base_unit: string;
}

export interface ExpenseAllocation extends AllocationLine {
  /** Valeur, quantité, poids ou volume qui a servi au partage. */
  basis: string;
  amount_dzd: string;
  percentage: string;
}

/** Coût d'une ligne d'achat, dépenses comprises. */
export interface LandedCostLine extends AllocationLine {
  version: number;
  is_estimated: boolean;
  product_cost_dzd: string;
  expenses_dzd: string;
  total_dzd: string;
  unit_cost_dzd: string;
  /** Même coût dans la devise de l'achat, à son taux. */
  unit_cost: string;
  currency: string;
  by_category: { category: ExpenseCategory; amount_dzd: string }[];
}

export interface LandedCostReport {
  /** Incomplet : des dépenses connues manquent encore. Estimé : aucune ne manque, mais une est approximative. */
  status: 'actual' | 'estimated' | 'incomplete';
  trip_in_progress: boolean;
  pending_dzd: string;
  unallocated_dzd: string;
  product_cost_dzd: string;
  expenses_dzd: string;
  total_dzd: string;
  /** Pour un voyage seulement : dépenses qu'aucun produit ne porte, et coût total. */
  not_carried_dzd?: string;
  trip_total_dzd?: string;
  items: LandedCostLine[];
}

export interface CostVersion {
  version: number;
  is_current: boolean;
  is_estimated: boolean;
  product_cost_dzd: string;
  expenses_dzd: string;
  total_dzd: string;
  quantity_base: string;
  unit_cost_dzd: string;
  /** Codes des dépenses prises en compte. */
  expenses: string[];
  calculated_at: string;
  /** Null pour un recalcul lancé hors de l'application. */
  calculated_by: string | null;
}

export interface AllocationPreview {
  issue: AllocationIssue | null;
  /** Produits dont le poids ou le volume manque. */
  products: string[];
  items: (AllocationLine & { amount: string | null })[];
}

export interface Expense {
  id: string;
  code: string;
  status: ExpenseStatus;
  trip_id: string | null;
  trip?: TripReference | null;
  /** Dépense propre à un achat ; sinon partagée par tous ceux du voyage. */
  purchase_id: string | null;
  purchase?: { id: string; code: string } | null;
  expense_category_id: string;
  category: ExpenseCategory;
  vendor: string | null;
  vendor_invoice_number: string | null;
  expense_date: string;
  currency_id: string;
  currency: Currency;
  amount: string;
  exchange_rate: string;
  rate_origin: Purchase['rate_origin'];
  amount_dzd: string;
  is_estimated: boolean;
  allocation_type: AllocationMethod;
  allocation_issue: AllocationIssue | null;
  /** Parts saisies, dans la devise de la dépense, par ligne d'achat. */
  manual_parts: Record<string, string> | null;
  /** Absentes des listes. */
  allocations?: ExpenseAllocation[];
  notes: string | null;
  created_by?: string | null;
  approved_by?: string | null;
  rejected_by?: string | null;
  rejection_reason: string | null;
  cancelled_by?: string | null;
  cancel_reason: string | null;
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
