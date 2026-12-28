import type {
  AdminCase,
  AdminCaseDetails,
  AdminCategory,
  AdminListingDetails,
  AdminMarketOverview,
  AdminOrder,
  AdminStoreDetails,
  Claim,
} from '../shared/types';
import { marketInfo, PIECE } from './storeData';

const STORE = { id: 'store-9', name: 'Sahara Textile' };

export const claim = (overrides: Partial<Claim> = {}): Claim => ({
  reason: 'damaged',
  status: 'open',
  closed_by: null,
  decision: null,
  created_at: '2026-12-27T09:00:00Z',
  closed_at: null,
  messages: [
    { author: 'buyer', body: 'Le verre est fêlé.', at: '2026-12-27T09:00:00Z' },
    { author: 'merchant', body: 'Rapportez-la, nous la changeons.', at: '2026-12-27T10:00:00Z' },
  ],
  ...overrides,
});

export const adminMarketOverview = (
  overrides: Partial<AdminMarketOverview> = {}
): AdminMarketOverview => ({
  waiting: { stores: 1, listings: 0, reports: 2, claims: 0 },
  stores: { open: 4, suspended: 1 },
  listings: { live: 37, removed: 0 },
  orders: {
    days: 30,
    placed: 12,
    lost: 2,
    delivered: 6,
    amount: '48500.00',
    wilayas: [{ wilaya: 16, count: 7 }],
  },
  weeks: Array.from({ length: 12 }, (_, week) => ({
    week: new Date(Date.UTC(2026, 9, 5 + week * 7)).toISOString().slice(0, 10),
    count: week % 4,
  })),
  ...overrides,
});

export const adminStore = (overrides: Partial<AdminStoreDetails> = {}): AdminStoreDetails => ({
  ...STORE,
  slug: 'sahara-textile',
  status: 'pending',
  is_open: false,
  submitted_at: '2026-12-26T09:00:00Z',
  logo: null,
  workspace: { id: 'ws-9', name: 'Sahara Import' },
  live_count: 0,
  open_cases_count: 0,
  status_reason: null,
  opened_at: null,
  headline: 'Tissus au mètre',
  description: null,
  phone: '0550 12 34 56',
  whatsapp: '0550 12 34 56',
  email: null,
  wilaya: 16,
  commune: null,
  address: '4, rue des Frères Bouadou',
  legal_name: null,
  registry_number: null,
  tax_number: null,
  delivery_enabled: false,
  pickup_enabled: true,
  banner: null,
  is_blocked: false,
  missing: [],
  listings: {},
  orders: { days: 90, by_status: {} },
  cases: [],
  logs: [],
  ...overrides,
});

export const adminListing = (
  overrides: Partial<AdminListingDetails> = {}
): AdminListingDetails => ({
  id: 'lst-9',
  slug: 'coton-imprime-ab12cd34',
  title: 'Coton imprimé',
  status: 'published',
  updated_at: '2026-12-26T09:00:00Z',
  is_visible: true,
  price: '900.000000',
  regular_price: null,
  image: null,
  store: STORE,
  category: marketInfo().categories[0] ?? null,
  open_reports_count: 1,
  unit_names: { unit: PIECE, base: PIECE },
  unit_quantity: '1.000000',
  description: 'Largeur 150 cm.',
  details: [{ label: 'Matière', value: 'Coton' }],
  status_reason: null,
  published_at: '2026-12-20T09:00:00Z',
  images: [],
  variants: [],
  cases: [],
  logs: [],
  ...overrides,
});

export const adminOrder = (overrides: Partial<AdminOrder> = {}): AdminOrder => ({
  id: 'ord-9',
  number: 'CM-7K2M-94QX',
  status: 'delivered',
  fulfilment: 'delivery',
  wilaya: 16,
  total: '2900.000000',
  created_at: '2026-12-24T09:00:00Z',
  store: STORE,
  open_claim_id: null,
  ...overrides,
});

export const adminCase = (overrides: Partial<AdminCase> = {}): AdminCase => ({
  id: 'case-1',
  kind: 'report',
  subject: 'Coton imprimé',
  reason: 'counterfeit',
  status: 'open',
  created_at: '2026-12-27T09:00:00Z',
  closed_at: null,
  store: STORE,
  is_answered: false,
  ...overrides,
});

export const reportCase = (overrides: Partial<AdminCaseDetails> = {}): AdminCaseDetails => ({
  ...adminCase(),
  message: 'Faux logo.',
  closed_by: null,
  decision: null,
  messages: [],
  store: { ...STORE, phone: '0550 12 34 56' },
  listing: { id: 'lst-9', title: 'Coton imprimé', status: 'published' },
  order: null,
  ...overrides,
});

export const claimCase = (overrides: Partial<AdminCaseDetails> = {}): AdminCaseDetails =>
  reportCase({
    ...claim(),
    id: 'case-2',
    kind: 'claim',
    subject: 'CM-7K2M-94QX',
    message: 'Le verre est fêlé.',
    is_answered: true,
    listing: null,
    order: {
      number: 'CM-7K2M-94QX',
      status: 'delivered',
      fulfilment: 'delivery',
      total: '2900.000000',
      created_at: '2026-12-24T09:00:00Z',
      payment_status: 'paid',
      payment_method: 'cash_on_delivery',
      contact_name: 'Yacine Haddad',
      contact_phone: '0661 22 33 44',
      contact_email: null,
      wilaya: 16,
      carrier: null,
      tracking_number: null,
      status_reason: null,
      items: [{ title: 'Montre classique', variant: null, quantity: 1, line_total: '2500.000000' }],
      events: [
        { status: 'pending', actor: 'customer', at: '2026-12-24T09:00:00Z' },
        { status: 'delivered', actor: 'merchant', at: '2026-12-26T09:00:00Z' },
      ],
    },
    ...overrides,
  });

export const adminCategories = (): AdminCategory[] => [
  {
    id: 'cat-1',
    slug: 'montres',
    name: { fr: 'Montres', ar: 'ساعات', en: 'Watches' },
    icon: 'watch',
    is_active: true,
    listings_count: 12,
  },
  {
    id: 'cat-2',
    slug: 'livres',
    name: { fr: 'Livres', ar: 'كتب', en: 'Books' },
    icon: 'book',
    is_active: true,
    listings_count: 0,
  },
];
