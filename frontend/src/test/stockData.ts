import type {
  ProductStock,
  PurchaseReception,
  StockBatch,
  StockLevel,
  StockMovement,
  StockTransfer,
  Warehouse,
} from '../shared/types';
import { product, unit } from './catalogData';

/** Stock tel que l'API le renvoie : la montre du catalogue, en cartons de 40. */

export const warehouse = (overrides: Partial<Warehouse> = {}): Warehouse => ({
  id: 'wh-1',
  code: 'DEP-0001',
  name: 'Dépôt principal',
  address: null,
  city: null,
  manager_name: null,
  manager_phone: null,
  is_default: true,
  is_active: true,
  products_count: 1,
  ...overrides,
});
export const SHOP = warehouse({
  id: 'wh-2',
  code: 'DEP-0002',
  name: 'Boutique',
  is_default: false,
  products_count: 0,
});

const DEPOT = { id: 'wh-1', code: 'DEP-0001', name: 'Dépôt principal' };
const PLACE_SHOP = { id: 'wh-2', code: 'DEP-0002', name: 'Boutique' };

export const stockLevel = (overrides: Partial<StockLevel> = {}): StockLevel => ({
  product: { ...product(), category: 'Montres' },
  on_hand: '277.000000',
  reserved: '0.000000',
  in_transit: '0.000000',
  min_stock_level: '0.000000',
  state: 'ok',
  value_dzd: '17312.500000',
  average_cost_dzd: '62.500000',
  ...overrides,
});

export const productStock = (overrides: Partial<ProductStock> = {}): ProductStock => ({
  ...stockLevel(),
  product: product(),
  places: [
    { warehouse: DEPOT, variant: null, on_hand: '237.000000', in_transit: '0.000000' },
    { warehouse: PLACE_SHOP, variant: null, on_hand: '40.000000', in_transit: '0.000000' },
  ],
  ...overrides,
});

export const batch = (overrides: Partial<StockBatch> = {}): StockBatch => ({
  id: 'batch-1',
  warehouse: DEPOT,
  variant: null,
  purchase: { id: 'pur-1', code: 'PUR-0001', supplier: 'Yiwu Trading' },
  adjustment: null,
  received_date: '2026-12-20',
  quantity_received: '400.000000',
  quantity_remaining: '237.000000',
  status: 'active',
  unit_cost_dzd: '62.500000',
  value_dzd: '14812.500000',
  ...overrides,
});

export const movement = (overrides: Partial<StockMovement> = {}): StockMovement => ({
  id: 'mov-1',
  type: 'adjustment',
  source: { type: 'adjustment', id: 'adj-1', code: 'ADJ-0001' },
  moved_on: '2026-12-21',
  warehouse: DEPOT,
  product: { ...product(), base_unit: unit('pcs') },
  variant: null,
  quantity: '-3.000000',
  quantity_after: '237.000000',
  reason: 'damaged',
  created_by: 'Amina Belkacem',
  created_at: '2026-12-21T10:00:00Z',
  unit_cost_dzd: '62.500000',
  total_cost_dzd: '-187.500000',
  ...overrides,
});

export const transfer = (overrides: Partial<StockTransfer> = {}): StockTransfer => ({
  id: 'tra-1',
  code: 'TRA-0001',
  status: 'in_transit',
  from: DEPOT,
  to: PLACE_SHOP,
  transfer_date: '2026-12-22',
  expected_date: '2026-12-29',
  received_date: null,
  notes: null,
  items: [{ product: product(), variant: null, quantity: '40.000000' }],
  created_by: 'Amina Belkacem',
  received_by: null,
  cancelled_by: null,
  cancelled_at: null,
  ...overrides,
});

export const reception = (overrides: Partial<PurchaseReception> = {}): PurchaseReception => ({
  id: 'rec-1',
  code: 'REC-0001',
  received_date: '2026-12-20',
  warehouse: DEPOT,
  items: [
    {
      purchase_item_id: 'item-1',
      product: product(),
      variant: null,
      quantity: '120.000000',
      quantity_missing: '0.000000',
    },
  ],
  notes: null,
  created_by: 'Amina Belkacem',
  created_at: '2026-12-20T10:00:00Z',
  cancelled_at: null,
  cancelled_by: null,
  cancel_reason: null,
  ...overrides,
});
