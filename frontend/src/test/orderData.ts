import type {
  Cart,
  CartLine,
  CartStore,
  MarketOrder,
  TrackedOrder,
  WantedLine,
} from '../shared/types';
import { shop } from './marketData';
import { PIECE } from './storeData';

const UNITS = { unit_names: { unit: PIECE, base: PIECE }, unit_quantity: '1.000000' };

export const cartLine = (overrides: Partial<CartLine> = {}): CartLine => ({
  ...UNITS,
  listing_id: 'lst-1',
  variant_id: null,
  slug: 'montre-classique-ab12cd34',
  title: 'Montre classique',
  variant: null,
  image: null,
  price: '2500.000000',
  regular_price: null,
  quantity: 1,
  total: '2500.000000',
  issue: null,
  available: null,
  ...overrides,
});

export const cartStore = (overrides: Partial<CartStore> = {}): CartStore => ({
  store: shop({ pickup_enabled: true }),
  lines: [cartLine()],
  fulfilment: 'delivery',
  payment_method: 'cash_on_delivery',
  subtotal: '2500.000000',
  delivery_fee: '400.000000',
  is_undeliverable: false,
  days_min: 1,
  days_max: 2,
  total: '2900.000000',
  is_ready: true,
  ...overrides,
});

export const cart = (overrides: Partial<Cart> = {}): Cart => ({
  stores: [cartStore()],
  gone: [],
  subtotal: '2500.000000',
  delivery_fee: '400.000000',
  total: '2900.000000',
  is_ready: true,
  ...overrides,
});

export const keptLine = (overrides: Partial<WantedLine & { title: string }> = {}) => ({
  listing_id: 'lst-1',
  variant_id: null,
  quantity: 1,
  title: 'Montre classique',
  ...overrides,
});

const FACTS = {
  number: 'CM-7K2M-94QX',
  status: 'pending',
  fulfilment: 'delivery',
  payment_status: 'pending',
  total: '2900.000000',
  created_at: '2026-12-28T09:00:00Z',
  contact_name: 'Yacine Haddad',
  contact_phone: '0661 22 33 44',
  contact_email: null,
  wilaya: 16,
  commune: 'Bab El Oued',
  address: '3, rue de la Casbah',
  note: null,
  subtotal: '2500.000000',
  delivery_fee: '400.000000',
  payment_method: 'cash_on_delivery',
  carrier: null,
  tracking_number: null,
  status_reason: null,
  expires_at: '2026-12-30T09:00:00Z',
} as const;

const ITEM = {
  title: 'Montre classique',
  variant: null,
  unit_names: UNITS.unit_names,
  quantity: 1,
  unit_price: '2500.000000',
  line_total: '2500.000000',
  image: null,
};

export const trackedOrder = (overrides: Partial<TrackedOrder> = {}): TrackedOrder => ({
  ...FACTS,
  paid_amount: '0',
  can_cancel: true,
  is_saved: false,
  can_claim: false,
  claim: null,
  store: { ...shop(), is_open: true },
  items: [{ ...ITEM, slug: 'montre-classique-ab12cd34' }],
  events: [{ status: 'pending', actor: 'customer', at: '2026-12-28T09:00:00.000Z' }],
  ...overrides,
});

export const marketOrder = (overrides: Partial<MarketOrder> = {}): MarketOrder => ({
  ...FACTS,
  id: 'ord-1',
  next_statuses: ['confirmed', 'refused'],
  sale: null,
  customer: null,
  warehouse: null,
  items: [
    {
      ...ITEM,
      id: 'item-1',
      listing_id: 'lst-1',
      product_id: 'prd-1',
      quantity_base: '1.000000',
      product: { code: 'PRD-0001', name: 'Montre' },
      is_short: false,
    },
  ],
  events: [
    {
      status: 'pending',
      actor: 'customer',
      at: '2026-12-28T09:00:00.000Z',
      by: null,
      reason: null,
    },
  ],
  ...overrides,
});
