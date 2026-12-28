import type { Locale } from '../i18n/I18nProvider';
import type { ProductVariant, Unit } from './catalog';
import type { Claim } from './marketAdmin';

/** Caba Market : boutique en ligne et annonces, côté commerçant. Les pages publiques sont dans modules/market. */

export interface Picture {
  url: string;
  thumbnail: string;
}
export interface SizedPicture extends Picture {
  width: number;
  height: number;
}
export interface ProductPhoto extends SizedPicture {
  id: string;
}

export interface Wilaya {
  code: number;
  name: string;
  name_ar: string;
}

export interface MarketCategory {
  id: string;
  slug: string;
  name: Record<Locale, string>;
  icon: string;
}

/** Réponse de GET /market : lue même quand la place de marché est fermée. */
export interface MarketInfo {
  is_open: boolean;
  wilayas: Wilaya[];
  categories: MarketCategory[];
}

export interface DeliveryRate {
  wilaya: number;
  fee: string;
  days_min: number | null;
  days_max: number | null;
}

export const STORE_STATUSES = ['draft', 'pending', 'active', 'closed', 'suspended'] as const;
export type StoreStatus = (typeof STORE_STATUSES)[number];
export type StoreAction = 'submit' | 'withdraw' | 'close' | 'reopen';
export type StoreGap = 'name' | 'phone' | 'wilaya' | 'address' | 'fulfilment' | 'rates';

export interface Store {
  id: string;
  slug: string;
  name: string;
  headline: string | null;
  description: string | null;
  status: StoreStatus;
  /** Motif de l'administration : à corriger, ou suspendue. */
  status_reason: string | null;
  /** Vue des visiteurs : active, et l'offre de l'espace le permet. */
  is_open: boolean;
  submitted_at: string | null;
  opened_at: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  wilaya: number | null;
  commune: string | null;
  address: string | null;
  legal_name: string | null;
  registry_number: string | null;
  tax_number: string | null;
  warehouse_id: string | null;
  delivery_enabled: boolean;
  delivery_note: string | null;
  free_delivery_from: string | null;
  pickup_enabled: boolean;
  pickup_note: string | null;
  logo: Picture | null;
  banner: Picture | null;
  rates: DeliveryRate[];
  /** Ce qui manque pour ouvrir. */
  missing: StoreGap[];
}

export interface StoreState {
  store: Store | null;
  suggestion: Partial<
    Record<
      'name' | 'phone' | 'email' | 'address' | 'legal_name' | 'registry_number' | 'tax_number',
      string | null
    >
  > | null;
  is_included: boolean;
  market_open: boolean;
  needs_review: boolean;
}

export const LISTING_STATUSES = [
  'draft',
  'pending',
  'published',
  'paused',
  'rejected',
  'removed',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export type ListingGap = 'product' | 'category' | 'photo' | 'variants';

interface UnitNames {
  unit: Pick<Unit, 'name' | 'symbol' | 'is_shared'>;
  base: Pick<Unit, 'name' | 'symbol' | 'is_shared'>;
}

/** Ce qu'une annonce dit de l'unité vendue. */
export interface SoldBy {
  unit_names: UnitNames;
  /** Contenu, dans l'unité de base : 40 pour un carton de 40 pièces. */
  unit_quantity: string;
}

export interface ListingVariant {
  id: string;
  variant_id: string;
  name: string;
  is_active: boolean;
  /** Null : le prix de l'annonce. */
  price: string | null;
  promo_price: string | null;
  quantity_left: number | null;
  available: number | null;
}

export interface Listing extends SoldBy {
  id: string;
  slug: string;
  title: string;
  status: ListingStatus;
  status_reason: string | null;
  is_live: boolean;
  price: string;
  promo_price: string | null;
  is_promoted: boolean;
  /** Limite fixée par le commerçant. Null : tout le stock du dépôt. */
  quantity_left: number | null;
  /** Null : stock non suivi. */
  available: number | null;
  sold_count: number;
  published_at: string | null;
  market_category_id: string | null;
  category: Omit<MarketCategory, 'id'> | null;
  image: SizedPicture | null;
  product: { id: string; code: string; name: string };
  variants: ListingVariant[];
}

export interface ListingDetails extends Listing {
  description: string | null;
  details: { label: string; value: string }[] | null;
  unit_id: string;
  promo_from: string | null;
  promo_until: string | null;
  missing: ListingGap[];
  store: { slug: string; name: string; status: StoreStatus; is_open: boolean };
}

type ListedUnit = Pick<Unit, 'id' | 'name' | 'symbol' | 'type' | 'is_shared'>;

/** Ce que l'annonce reprend de la fiche du produit. */
export interface ListedProduct {
  id: string;
  code: string;
  name: string;
  name_ar: string | null;
  description: string | null;
  is_active: boolean;
  is_sellable: boolean;
  track_inventory: boolean;
  sale_unit_id: string | null;
  base_unit: ListedUnit;
  packagings: { unit: ListedUnit; quantity: string }[];
  variants: Pick<ProductVariant, 'id' | 'name' | 'is_active'>[];
  images: ProductPhoto[];
}

/* ---------- Pages publiques : ce que l'API donne à tout visiteur ---------- */

export type Availability = 'in_stock' | 'low' | 'out';

/** Prix du jour. « regular_price » est le prix barré, quand il y a une promotion. */
interface OfferPrice {
  price: string;
  regular_price: string | null;
  availability: Availability;
  /** Donné seulement quand il ne reste presque rien. */
  left: number | null;
}

export interface OfferCard extends SoldBy, OfferPrice {
  id: string;
  slug: string;
  title: string;
  /** Des variantes à des prix différents : « à partir de ». */
  has_range: boolean;
  has_variants: boolean;
  promo_until: string | null;
  image: SizedPicture | null;
  store: { slug: string; name: string };
  category: Omit<MarketCategory, 'id'> | null;
}

export interface OfferVariant extends OfferPrice {
  id: string;
  name: string;
}

export interface Offer extends Omit<OfferCard, 'store'> {
  description: string | null;
  details: { label: string; value: string }[] | null;
  published_at: string;
  images: SizedPicture[];
  variants: OfferVariant[];
  store: Pick<ShopCard, 'slug' | 'name' | 'headline' | 'wilaya' | 'logo'> & ShopDelivery;
  similar: OfferCard[];
}

export interface ShopCard {
  slug: string;
  name: string;
  headline: string | null;
  wilaya: number | null;
  logo: Picture | null;
  banner: Picture | null;
}

export interface ShopDelivery {
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  free_delivery_from: string | null;
  rates: DeliveryRate[];
}

export interface Shop
  extends
    ShopCard,
    ShopDelivery,
    Pick<
      Store,
      | 'description'
      | 'phone'
      | 'whatsapp'
      | 'email'
      | 'commune'
      | 'address'
      | 'legal_name'
      | 'registry_number'
      | 'tax_number'
      | 'delivery_note'
      | 'pickup_note'
    > {}

export interface MarketHome {
  popular: OfferCard[];
  newest: OfferCard[];
  promotions: OfferCard[];
  stores: ShopCard[];
  categories: (Omit<MarketCategory, 'id'> & { listings_count: number })[];
}

/* ---------- Panier et commandes ---------- */

export type Fulfilment = 'delivery' | 'pickup';
export type OrderPaymentMethod = 'cash_on_delivery' | 'pay_at_pickup';

/** Ce que le navigateur envoie : jamais un prix. */
export interface WantedLine {
  listing_id: string;
  variant_id: string | null;
  quantity: number;
}

export interface CartLine extends WantedLine, SoldBy {
  slug: string;
  title: string;
  variant: string | null;
  image: SizedPicture | null;
  price: string;
  regular_price: string | null;
  total: string;
  /** « limited » : il n'en reste que « available ». */
  issue: 'out' | 'limited' | null;
  available: number | null;
}

/** Part du panier qui revient à une boutique : elle deviendra une commande. */
export interface CartStore {
  store: ShopDelivery &
    Pick<
      Shop,
      'slug' | 'name' | 'wilaya' | 'commune' | 'address' | 'logo' | 'delivery_note' | 'pickup_note'
    >;
  lines: CartLine[];
  fulfilment: Fulfilment;
  payment_method: OrderPaymentMethod;
  subtotal: string;
  /** Null tant que la wilaya n'est pas choisie, ou si la boutique n'y livre pas. */
  delivery_fee: string | null;
  is_undeliverable: boolean;
  days_min: number | null;
  days_max: number | null;
  total: string;
  is_ready: boolean;
}

/** Panier relu par l'API, aux prix et au stock du moment. */
export interface Cart {
  stores: CartStore[];
  /** Plus en vente. */
  gone: Omit<WantedLine, 'quantity'>[];
  subtotal: string;
  delivery_fee: string;
  total: string;
  is_ready: boolean;
}

export interface PlacedOrder {
  number: string;
  total: string;
  fulfilment: Fulfilment;
  store: string;
  /** Ouvre le suivi sans compte. */
  key: string;
}

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'shipped',
  'delivered',
  'refunded',
  'refused',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderPaymentStatus = 'pending' | 'partial' | 'paid' | 'refund_due' | 'refunded';

interface OrderFacts {
  number: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  /** Null quand il n'y a plus rien à payer. */
  payment_status: OrderPaymentStatus | null;
  total: string;
  created_at: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  wilaya: number | null;
  commune: string | null;
  address: string | null;
  note: string | null;
  subtotal: string;
  delivery_fee: string;
  payment_method: OrderPaymentMethod;
  carrier: string | null;
  tracking_number: string | null;
  status_reason: string | null;
  /** Une commande en attente s'annule d'elle-même à cette heure. */
  expires_at: string | null;
}

interface OrderedItem {
  title: string;
  variant: string | null;
  unit_names: UnitNames;
  quantity: number;
  unit_price: string;
  line_total: string;
  image: SizedPicture | null;
}

interface OrderEvent {
  status: OrderStatus;
  actor: 'customer' | 'merchant' | 'system';
  at: string;
}

/** Commande vue par son acheteur. */
export interface TrackedOrder extends OrderFacts {
  paid_amount: string;
  can_cancel: boolean;
  /** Dans le compte d'un acheteur. */
  is_saved: boolean;
  can_claim: boolean;
  /** La dernière, s'il y en a eu plusieurs. */
  claim: Claim | null;
  store: Pick<
    Shop,
    | 'slug'
    | 'name'
    | 'phone'
    | 'whatsapp'
    | 'email'
    | 'wilaya'
    | 'commune'
    | 'address'
    | 'pickup_note'
    | 'logo'
    | 'legal_name'
    | 'registry_number'
  > & { is_open: boolean };
  items: (OrderedItem & { /** Null si l'annonce n'est plus en ligne. */ slug: string | null })[];
  events: OrderEvent[];
}

/** Commande dans la liste d'un acheteur connecté. */
export interface MyOrder extends Pick<
  OrderFacts,
  'number' | 'status' | 'fulfilment' | 'payment_status' | 'total' | 'created_at'
> {
  key: string;
  store: { name: string; logo: Picture | null };
  items_count: number;
  /** Les premiers seulement. */
  items: Pick<OrderedItem, 'title' | 'image'>[];
}

export interface SavedAddress {
  id: string;
  label: string | null;
  contact_name: string;
  contact_phone: string;
  wilaya: number;
  commune: string | null;
  address: string;
  /** Une seule par compte : elle remplit la commande d'avance. */
  is_default: boolean;
}

/** Commande vue par la boutique qui la reçoit. */
export interface MarketOrder extends OrderFacts {
  id: string;
  next_statuses: OrderStatus[];
  /** Vente créée quand la commande est acceptée. */
  sale: {
    id: string;
    code: string;
    status: string;
    paid_amount: string;
    balance_due: string;
  } | null;
  /** Dans les listes seulement. */
  items_count?: number;
  has_open_claim?: boolean;
  /** Absents des listes. */
  customer?: { id: string; code: string; name: string } | null;
  warehouse?: { id: string; code: string; name: string } | null;
  items?: (OrderedItem & {
    id: string;
    listing_id: string | null;
    product_id: string;
    quantity_base: string;
    product: { code: string; name: string };
    /** Le dépôt n'a plus assez de pièces pour l'accepter. */
    is_short: boolean;
  })[];
  events?: (OrderEvent & { by: string | null; reason: string | null })[];
  claim?: Claim | null;
}

/** « to_collect » : remises à l'acheteur, mais pas encore payées. */
export const ORDER_GROUPS = ['pending', 'open', 'to_collect', 'done', 'claims'] as const;
export type OrderGroup = (typeof ORDER_GROUPS)[number];
