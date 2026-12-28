import type { PaymentMethod, PriceBasis, Product, ProductVariant, Unit } from './catalog';
import type { ProductNames, StockBatch } from './inventory';
import type { InvoiceRef } from './invoices';
import type { OrderStatus } from './market';
import type { DecidedPrice } from './profitability';

/** Clients et ventes, en dinars. Coûts et marges sont absents pour un rôle qui ne les voit pas. */

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  tax_id: string | null;
  /** Au-delà, l'application prévient sans bloquer. */
  credit_limit: string | null;
  notes: string | null;
  is_active: boolean;
  /** Reste à payer sur toutes ses ventes ; négatif si l'entreprise lui doit de l'argent. */
  balance: string;
  sales_total: string;
  sales_count: number;
  last_sale_date: string | null;
}

export type CustomerOption = Pick<
  Customer,
  'id' | 'code' | 'name' | 'phone' | 'is_active' | 'credit_limit' | 'balance'
>;

export const SALE_STATUSES = ['draft', 'confirmed', 'cancelled'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];
export type SalePaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refund_due';
/** Filtres : « owing » réunit tout ce qui reste à encaisser. */
export const SALE_PAYMENT_FILTERS = [
  'owing',
  'overdue',
  'unpaid',
  'partial',
  'paid',
  'refund_due',
] as const;

export const RETURN_REASONS = ['defective', 'wrong_item', 'changed_mind', 'other'] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

/** Null quand il n'y a rien à rapporter : vente offerte, ou coût nul. */
export interface Margin {
  gross_profit: string;
  /** Bénéfice rapporté au prix de vente. */
  margin_percentage: string | null;
  /** Bénéfice rapporté au coût. */
  markup_percentage: string | null;
}

export interface SaleItem extends Partial<Margin> {
  id: string;
  product_id: string;
  product?: Product;
  variant_id: string | null;
  variant?: Pick<ProductVariant, 'id' | 'code' | 'name'> | null;
  unit_id: string;
  unit: Unit;
  quantity: string;
  quantity_base: string;
  /** Rendue par le client, dans l'unité de base. */
  quantity_returned: string;
  unit_price: string;
  price_basis: PriceBasis;
  discount_percentage: string;
  discount_amount: string;
  line_total: string;
  price_per_base_unit: string;
  notes: string | null;
  /** Figés à la confirmation. */
  unit_cost_dzd?: string;
  total_cost_dzd?: string;
  lots?: {
    quantity: string;
    unit_cost_dzd: string;
    purchase: { id: string; code: string } | null;
  }[];
}

/** Ligne vendue, avec la vente dont elle vient. */
export interface SoldLine extends SaleItem {
  sale: {
    id: string;
    code: string;
    sale_date: string;
    customer: { id: string; name: string } | null;
  };
}

interface Cancellable {
  created_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
}

export interface SalePayment extends Cancellable {
  id: string;
  type: 'payment' | 'refund';
  payment_date: string;
  method: PaymentMethod;
  amount: string;
  reference: string | null;
  notes: string | null;
}

export interface SaleReturn extends Cancellable {
  id: string;
  code: string;
  return_date: string;
  reason: ReturnReason;
  notes: string | null;
  warehouse: StockBatch['warehouse'];
  amount: string;
  /** Avoir en vigueur. */
  credit_note: InvoiceRef | null;
  items: {
    sale_item_id: string;
    /** Null si la ligne a disparu de la vente depuis. */
    product: ProductNames | null;
    variant: Pick<ProductVariant, 'id' | 'code' | 'name'> | null;
    quantity: string;
    /** Faux : pièce perdue, son coût reste à la charge de la vente. */
    restock: boolean;
    amount: string;
  }[];
}

export const SALE_SOURCES = ['internal', 'market'] as const;
export type SaleSource = (typeof SALE_SOURCES)[number];

export interface Sale extends Partial<Margin> {
  id: string;
  code: string;
  /** « market » : née d'une commande de Caba Market, dont elle suit les changements d'état. */
  source: SaleSource;
  market_order?: { id: string; number: string; status: OrderStatus } | null;
  status: SaleStatus;
  next_statuses: SaleStatus[];
  is_editable: boolean;
  /** Null tant que la vente n'est pas confirmée. */
  payment_status: SalePaymentStatus | null;
  is_overdue: boolean;
  customer_id: string | null;
  customer?: Pick<Customer, 'id' | 'code' | 'name' | 'phone' | 'email'> | null;
  warehouse_id: string | null;
  warehouse?: StockBatch['warehouse'] | null;
  sale_date: string;
  due_date: string | null;
  subtotal: string;
  discount_amount: string;
  tax_amount: string;
  shipping_cost: string;
  total_amount: string;
  returned_amount: string;
  paid_amount: string;
  /** Négatif : à rendre au client. */
  balance_due: string;
  /** Facture en vigueur. */
  invoice?: InvoiceRef | null;
  /** Absents des listes. */
  items?: SaleItem[];
  payments?: SalePayment[];
  returns?: SaleReturn[];
  /** Retours, taxe et livraison déduits. */
  revenue?: string;
  cost_of_goods?: string;
  notes: string | null;
  created_by?: string | null;
  cancelled_at: string | null;
  cancelled_by?: string | null;
  cancel_reason: string | null;
}

/** De quoi fixer un prix pendant la saisie. */
export interface SaleHint {
  track_inventory: boolean;
  on_hand: string;
  /** Promises à des commandes en ligne qui attendent une réponse : comprises dans « on_hand ». */
  reserved: string;
  /** Prix décidés par l'entreprise, par unité. */
  prices: DecidedPrice[];
  last_sale: SoldLine | null;
  last_sale_to_customer: SoldLine | null;
  /** Lots du dépôt, dans l'ordre où ils sortiraient. */
  lots?: { quantity: string; unit_cost_dzd: string }[];
}
