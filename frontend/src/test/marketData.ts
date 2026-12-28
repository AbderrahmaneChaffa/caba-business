import type { Offer, OfferCard, Shop } from '../shared/types';
import { marketInfo, PIECE } from './storeData';

const category = marketInfo().categories[0] ?? null;

export const offerCard = (overrides: Partial<OfferCard> = {}): OfferCard => ({
  id: 'lst-1',
  slug: 'montre-classique-ab12cd34',
  title: 'Montre classique',
  unit_names: { unit: PIECE, base: PIECE },
  unit_quantity: '1.000000',
  price: '2500.000000',
  regular_price: null,
  availability: 'in_stock',
  left: null,
  has_range: false,
  has_variants: false,
  promo_until: null,
  image: null,
  store: { slug: 'atelier-belkacem', name: 'Atelier Belkacem' },
  category,
  ...overrides,
});

export const offer = (overrides: Partial<Offer> = {}): Offer => ({
  ...offerCard(),
  description: 'Boîtier acier.',
  details: [{ label: 'Garantie', value: '6 mois' }],
  published_at: '2026-12-22T09:00:00Z',
  images: [],
  variants: [],
  similar: [],
  store: {
    slug: 'atelier-belkacem',
    name: 'Atelier Belkacem',
    headline: null,
    wilaya: 16,
    logo: null,
    delivery_enabled: true,
    pickup_enabled: true,
    free_delivery_from: '5000.000000',
    rates: [{ wilaya: 16, fee: '400.000000', days_min: 1, days_max: 3 }],
  },
  ...overrides,
});

export const shop = (overrides: Partial<Shop> = {}): Shop => ({
  slug: 'atelier-belkacem',
  name: 'Atelier Belkacem',
  headline: 'Montres et cuir',
  wilaya: 16,
  logo: null,
  banner: null,
  description: null,
  phone: '0550 12 34 56',
  whatsapp: '0550 12 34 56',
  email: null,
  commune: null,
  address: '12, rue Didouche Mourad',
  legal_name: null,
  registry_number: null,
  tax_number: null,
  delivery_enabled: true,
  delivery_note: null,
  free_delivery_from: null,
  pickup_enabled: false,
  pickup_note: null,
  rates: [{ wilaya: 16, fee: '400.000000', days_min: 1, days_max: 2 }],
  ...overrides,
});
