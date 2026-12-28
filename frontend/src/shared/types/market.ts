import type { Locale } from '../i18n/I18nProvider';
import type { ProductVariant, Unit } from './catalog';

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
