import type { ListedProduct, ListingDetails, MarketInfo, Store, StoreState } from '../shared/types';

export const PIECE = {
  id: 'unit-pcs',
  name: 'Piece',
  symbol: 'pcs',
  type: 'count',
  is_shared: true,
} as const;
const CARTON = {
  id: 'unit-ctn',
  name: 'Carton',
  symbol: 'ctn',
  type: 'count',
  is_shared: true,
} as const;

export const marketInfo = (overrides: Partial<MarketInfo> = {}): MarketInfo => ({
  is_open: true,
  wilayas: [
    { code: 9, name: 'Blida', name_ar: 'البليدة' },
    { code: 16, name: 'Alger', name_ar: 'الجزائر' },
    { code: 31, name: 'Oran', name_ar: 'وهران' },
  ],
  categories: [
    {
      id: 'cat-1',
      slug: 'montres-bijoux',
      name: { fr: 'Montres et bijoux', ar: 'ساعات ومجوهرات', en: 'Watches and jewellery' },
      icon: 'watch',
    },
  ],
  ...overrides,
});

export const store = (overrides: Partial<Store> = {}): Store => ({
  id: 'store-1',
  slug: 'atelier-belkacem',
  name: 'Atelier Belkacem',
  headline: null,
  description: null,
  status: 'active',
  status_reason: null,
  is_open: true,
  submitted_at: '2026-12-20T09:00:00Z',
  opened_at: '2026-12-21T09:00:00Z',
  phone: '0550 12 34 56',
  whatsapp: null,
  email: null,
  wilaya: 16,
  commune: null,
  address: '12, rue Didouche Mourad',
  legal_name: null,
  registry_number: null,
  tax_number: null,
  warehouse_id: null,
  delivery_enabled: true,
  delivery_note: null,
  free_delivery_from: null,
  pickup_enabled: false,
  pickup_note: null,
  logo: null,
  banner: null,
  rates: [{ wilaya: 16, fee: '400.000000', days_min: 1, days_max: 2 }],
  missing: [],
  ...overrides,
});

export const storeState = (overrides: Partial<StoreState> = {}): StoreState => ({
  store: store(),
  suggestion: null,
  is_included: true,
  market_open: true,
  needs_review: true,
  ...overrides,
});

export const listedProduct = (overrides: Partial<ListedProduct> = {}): ListedProduct => ({
  id: 'prd-1',
  code: 'PRD-0001',
  name: 'Montre',
  name_ar: null,
  description: null,
  is_active: true,
  is_sellable: true,
  track_inventory: true,
  sale_unit_id: null,
  base_unit: PIECE,
  packagings: [{ unit: CARTON, quantity: '40.000000' }],
  variants: [],
  images: [],
  ...overrides,
});

export const listing = (overrides: Partial<ListingDetails> = {}): ListingDetails => ({
  id: 'lst-1',
  slug: 'montre-classique-ab12cd34',
  title: 'Montre classique',
  status: 'published',
  status_reason: null,
  is_live: true,
  price: '2500.000000',
  promo_price: null,
  is_promoted: false,
  unit_names: { unit: PIECE, base: PIECE },
  unit_quantity: '1.000000',
  quantity_left: 12,
  available: 12,
  sold_count: 0,
  published_at: '2026-12-22T09:00:00Z',
  market_category_id: 'cat-1',
  category: marketInfo().categories[0] ?? null,
  image: null,
  product: { id: 'prd-1', code: 'PRD-0001', name: 'Montre' },
  variants: [],
  description: null,
  details: [],
  unit_id: PIECE.id,
  promo_from: null,
  promo_until: null,
  missing: [],
  store: { slug: 'atelier-belkacem', name: 'Atelier Belkacem', status: 'active', is_open: true },
  ...overrides,
});
