import type { Product, ProductVariant, Unit } from './catalog';

/** Stock, tel que l'API le renvoie. Les coûts sont absents pour un rôle qui ne les voit pas. */

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  manager_name: string | null;
  manager_phone: string | null;
  is_default: boolean;
  is_active: boolean;
  /** Produits différents qui s'y trouvent. */
  products_count: number;
}

type Place = Pick<Warehouse, 'id' | 'code' | 'name'>;
type VariantReference = Pick<ProductVariant, 'id' | 'code' | 'name'>;
export type ProductNames = Pick<Product, 'id' | 'code' | 'name'> &
  Partial<Pick<Product, 'name_fr' | 'name_ar'>> & { base_unit: Unit };

export const STOCK_STATES = ['in_stock', 'low', 'out'] as const;

export interface StockLevel {
  product: Pick<
    Product,
    'id' | 'code' | 'name' | 'name_fr' | 'name_ar' | 'is_active' | 'base_unit' | 'packagings'
  > & { category: string | null };
  on_hand: string;
  /** Part de « on_hand » promise à des commandes en ligne sans réponse. */
  reserved: string;
  /** Partis d'un dépôt, pas encore arrivés dans l'autre. */
  in_transit: string;
  min_stock_level: string;
  state: 'ok' | 'low' | 'out';
  value_dzd?: string;
  average_cost_dzd?: string | null;
}

export interface ProductStock extends Omit<StockLevel, 'product'> {
  product: Product;
  places: {
    warehouse: Place;
    variant: VariantReference | null;
    on_hand: string;
    in_transit: string;
  }[];
}

export interface StockBatch {
  id: string;
  warehouse: Place;
  variant: VariantReference | null;
  purchase: { id: string; code: string; supplier: string } | null;
  adjustment: { id: string; code: string; reason: AdjustmentReason } | null;
  received_date: string;
  quantity_received: string;
  quantity_remaining: string;
  status: 'active' | 'in_transit';
  unit_cost_dzd?: string;
  value_dzd?: string;
}

export const MOVEMENT_TYPES = [
  'in',
  'out',
  'adjustment',
  'transfer_out',
  'transfer_in',
  'return',
  'revaluation',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export interface StockMovement {
  id: string;
  type: MovementType;
  /** Pour un retour, « id » est celui de la vente. */
  source: { type: string; id: string | null; code: string | null };
  moved_on: string;
  warehouse: Place;
  product: ProductNames;
  variant: VariantReference | null;
  /** Signée : ce qui entre ou sort. Zéro quand seul le coût change. */
  quantity: string;
  quantity_after: string;
  /** Raison d'une correction, ou motif saisi pour une annulation. */
  reason: string | null;
  created_by: string | null;
  created_at: string;
  unit_cost_dzd?: string;
  total_cost_dzd?: string;
}

/** Raisons proposées selon ce que la correction fait au stock. */
export const ADJUSTMENT_REASONS = {
  correction: ['count_correction'],
  decrease: ['damaged', 'lost', 'theft', 'expired', 'promotional', 'other'],
  increase: ['opening', 'found', 'other'],
} as const;
export type AdjustmentType = keyof typeof ADJUSTMENT_REASONS;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[AdjustmentType][number];

export interface StockTransfer {
  id: string;
  code: string;
  status: 'in_transit' | 'received' | 'cancelled';
  from: Place;
  to: Place;
  transfer_date: string;
  expected_date: string | null;
  received_date: string | null;
  notes: string | null;
  items: { product: ProductNames; variant: VariantReference | null; quantity: string }[];
  created_by: string | null;
  received_by: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
}

interface ValuationLine {
  /** Null pour les produits sans catégorie. */
  id: string | null;
  name: string | null;
  products: number;
  value_dzd: string;
}

export interface StockValuation {
  total_dzd: string;
  products: number;
  in_transit_dzd: string;
  by_warehouse: ValuationLine[];
  by_category: ValuationLine[];
}

export interface PurchaseReception {
  id: string;
  code: string;
  received_date: string;
  warehouse: Place;
  items: {
    /** Null, comme le produit, si la ligne a été retirée de l'achat après l'annulation. */
    purchase_item_id: string | null;
    product: ProductNames | null;
    variant: VariantReference | null;
    quantity: string;
    quantity_missing: string;
  }[];
  notes: string | null;
  created_by: string | null;
  created_at: string;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
}
