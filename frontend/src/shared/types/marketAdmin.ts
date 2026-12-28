import type {
  Fulfilment,
  ListingStatus,
  MarketCategory,
  MarketOrder,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
  Picture,
  SizedPicture,
  SoldBy,
  StoreGap,
  StoreStatus,
} from './market';
import type { PlatformLog } from './admin';

/** Administration de Caba Market : ce que les boutiques montrent au public, et des nombres. */

export const REPORT_REASONS = [
  'prohibited',
  'counterfeit',
  'misleading',
  'offensive',
  'scam',
  'other',
] as const;
export const CLAIM_REASONS = [
  'not_received',
  'damaged',
  'wrong_item',
  'not_as_described',
  'refund',
  'other',
] as const;
export const CASE_KINDS = ['claim', 'report'] as const;
export const CASE_STATUSES = ['open', 'resolved', 'dismissed'] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ClaimReason = (typeof CLAIM_REASONS)[number];
export type CaseKind = (typeof CASE_KINDS)[number];
export type CaseStatus = (typeof CASE_STATUSES)[number];
export type CaseAuthor = 'buyer' | 'merchant' | 'platform';

/** Réclamation telle que l'acheteur, la boutique et l'administration la lisent. */
export interface Claim {
  reason: ClaimReason;
  status: CaseStatus;
  closed_by: 'buyer' | 'platform' | null;
  /** Explication de l'administration. */
  decision: string | null;
  created_at: string;
  closed_at: string | null;
  messages: { author: CaseAuthor; body: string; at: string }[];
}

interface Named {
  id: string;
  name: string;
}

export interface AdminMarketOverview {
  waiting: Record<'stores' | 'listings' | 'reports' | 'claims', number>;
  stores: { open: number; suspended: number };
  listings: { live: number; removed: number };
  orders: {
    days: number;
    placed: number;
    /** Refusées ou annulées. */
    lost: number;
    delivered: number;
    amount: string;
    wilayas: { wilaya: number; count: number }[];
  };
  weeks: { week: string; count: number }[];
}

export interface AdminStore {
  id: string;
  slug: string;
  name: string;
  status: StoreStatus;
  is_open: boolean;
  submitted_at: string | null;
  logo: Picture | null;
  workspace: Named | null;
  live_count: number;
  open_cases_count: number;
}
export type AdminStoreAction = 'approve' | 'send_back' | 'suspend' | 'restore';

export interface AdminStoreDetails extends AdminStore {
  status_reason: string | null;
  opened_at: string | null;
  headline: string | null;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  wilaya: number | null;
  commune: string | null;
  address: string | null;
  legal_name: string | null;
  registry_number: string | null;
  tax_number: string | null;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  banner: Picture | null;
  /** Ouverte, mais l'accès ou l'offre de l'espace la cache. */
  is_blocked: boolean;
  missing: StoreGap[];
  listings: Partial<Record<ListingStatus, number>>;
  orders: { days: number; by_status: Partial<Record<OrderStatus, number>> };
  cases: AdminCase[];
  logs: PlatformLog[];
}

export interface AdminListing {
  id: string;
  slug: string;
  title: string;
  status: ListingStatus;
  updated_at: string;
  /** Vue des acheteurs en ce moment. */
  is_visible: boolean;
  price: string;
  regular_price: string | null;
  image: SizedPicture | null;
  store: Named;
  category: Pick<MarketCategory, 'id' | 'name' | 'icon'> | null;
  open_reports_count: number;
}
export type AdminListingAction = 'approve' | 'reject' | 'remove' | 'restore';

export interface AdminListingDetails extends AdminListing, SoldBy {
  description: string | null;
  details: { label: string; value: string }[] | null;
  status_reason: string | null;
  published_at: string | null;
  images: SizedPicture[];
  variants: { id: string; name: string; price: string; regular_price: string | null }[];
  cases: AdminCase[];
  logs: PlatformLog[];
}

export interface AdminOrder {
  id: string;
  number: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  wilaya: number | null;
  total: string;
  created_at: string;
  store: Named;
  open_claim_id: string | null;
}

export interface AdminCase {
  id: string;
  kind: CaseKind;
  /** Titre de l'annonce, nom de la boutique ou numéro de la commande. */
  subject: string;
  reason: ReportReason | ClaimReason;
  status: CaseStatus;
  created_at: string;
  closed_at: string | null;
  store: Named;
  is_answered: boolean;
}

export interface AdminCaseDetails extends Omit<AdminCase, 'store'> {
  message: string | null;
  closed_by: Claim['closed_by'];
  decision: string | null;
  messages: Claim['messages'];
  store: Named & { phone: string | null };
  listing: { id: string; title: string; status: ListingStatus } | null;
  /** Seulement dans une réclamation : l'acheteur a demandé de l'aide. */
  order: {
    number: string;
    status: OrderStatus;
    fulfilment: Fulfilment;
    total: string;
    created_at: string;
    payment_status: OrderPaymentStatus | null;
    payment_method: OrderPaymentMethod;
    contact_name: string;
    contact_phone: string;
    contact_email: string | null;
    wilaya: number | null;
    carrier: string | null;
    tracking_number: string | null;
    status_reason: string | null;
    items: { title: string; variant: string | null; quantity: number; line_total: string }[];
    events: Pick<NonNullable<MarketOrder['events']>[number], 'status' | 'actor' | 'at'>[];
  } | null;
}

export interface AdminCategory extends MarketCategory {
  is_active: boolean;
  listings_count: number;
}
