/** Administration de la plateforme (`/admin`). Aucun de ces types ne porte de donnée commerciale, sauf `SupportView`. */

export const WORKSPACE_STATUSES = ['active', 'trial', 'suspended', 'cancelled'] as const;
export type WorkspaceStatus = (typeof WORKSPACE_STATUSES)[number];

export const SUBSCRIPTION_STATUSES = [
  'trial',
  'active',
  'past_due',
  'cancelled',
  'expired',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const USER_STATUSES = ['active', 'suspended', 'unverified', 'admin'] as const;

export const USAGE_KEYS = [
  'users',
  'trips',
  'products',
  'purchases',
  'expenses',
  'ai_tokens',
  'storage_mb',
] as const;

export interface GrowthWeek {
  /** Lundi de la semaine. */
  week: string;
  users: number;
  workspaces: number;
}

export interface AdminOverview {
  users: {
    total: number;
    verified: number;
    suspended: number;
    active: number;
    recent: number;
    /** Acheteurs de Caba Market, sans espace de travail. */
    customers: number;
  };
  workspaces: { total: number; by_status: Record<WorkspaceStatus, number>; recent: number };
  subscriptions: {
    by_plan: { name: string; slug: string; active: number; trial: number }[];
    /** Montant décimal exact. */
    expected_monthly: string;
    /** Montant vraiment reçu depuis le début du mois. */
    received_month: string;
    /** Justificatifs à vérifier. */
    payments_waiting: number;
    /** Espaces en lecture seule, faute de paiement. */
    unpaid: number;
    trials_ending: number;
  };
  growth: GrowthWeek[];
  /** Sur les dernières 24 heures. */
  alerts: { failed_logins: number; errors: number; failed_jobs: number };
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  account: 'merchant' | 'customer';
  is_active: boolean;
  is_super_admin: boolean;
  email_verified_at: string | null;
  two_factor_enabled: boolean;
  workspaces_count: number;
  last_login_at: string | null;
  created_at: string;
}

export interface AdminUserDetails extends AdminUser {
  phone: string | null;
  locale: string;
  timezone: string;
  sessions: number;
  workspaces: {
    id: string;
    name: string;
    role: string | null;
    status: string;
    is_owner: boolean;
  }[];
  logs: PlatformLog[];
}

export interface AdminWorkspace {
  id: string;
  name: string;
  status: WorkspaceStatus;
  owner: { id: string; name: string; email: string } | null;
  plan: { slug: string; name: string } | null;
  subscription_status: SubscriptionStatus | null;
  ends_at: string | null;
  members_count: number;
  created_at: string;
}

export interface AdminWorkspaceDetails extends AdminWorkspace {
  usage: Record<(typeof USAGE_KEYS)[number], { used: number; maximum: number | null }>;
  last_activity_at: string | null;
  members: { id: string; name: string; email: string; role: string | null; status: string }[];
  subscriptions: AdminSubscription[];
  support: SupportAccess[];
  logs: PlatformLog[];
}

export interface AdminSubscription {
  id: string;
  workspace: { id: string; name: string; owner: string | null };
  plan: { id: string; slug: string; name: string };
  status: SubscriptionStatus;
  billing_cycle: 'monthly' | 'yearly';
  /** Montant décimal exact. */
  amount: string;
  currency: string;
  starts_at: string;
  ends_at: string | null;
}

export interface AdminPlan {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  trial_days: number;
  limits: Record<string, number>;
  features: Record<string, boolean>;
  is_active: boolean;
  subscribers?: number;
}

export interface SupportAccess {
  id: string;
  reason: string;
  status: 'pending' | 'approved' | 'refused' | 'closed';
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  expires_at: string | null;
  created_at: string;
}

interface SupportRow {
  code: string;
  status: string;
  date: string | null;
}

/** Données d'un commerçant, lisibles avec son accord seulement. */
export interface SupportView {
  trips: (SupportRow & { name: string })[];
  purchases: (SupportRow & { total_dzd: string })[];
  expenses: (SupportRow & {
    name: string | null;
    total_dzd: string;
    allocation_issue: string | null;
  })[];
  activity: {
    id: string;
    event: 'created' | 'updated' | 'deleted';
    type: string;
    user: string | null;
    at: string;
  }[];
  expires_at: string;
}

export const LOG_CATEGORIES = ['security', 'admin', 'system'] as const;

export interface PlatformLog {
  id: string;
  category: (typeof LOG_CATEGORIES)[number];
  event: string;
  label: string | null;
  reason: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  target: { type: string; id: string } | null;
  user: { id: string; name: string; email: string } | null;
  at: string;
}

export interface AdminAnnouncement {
  id: string;
  level: 'info' | 'warning';
  title: { fr: string; ar?: string | null; en?: string | null };
  body: { fr: string; ar?: string | null; en?: string | null };
  starts_at: string;
  ends_at: string | null;
  state: 'scheduled' | 'current' | 'ended';
}

export const SERVICES = ['database', 'redis', 'queue', 'storage', 'worker', 'scheduler'] as const;

export interface SystemState {
  services: Record<(typeof SERVICES)[number], { ok: boolean; ms: number | null }>;
  /** Ce qui demande une intervention : un service, « backup », « disk », « failed_jobs » ou « debug ». */
  problems: string[];
  /** Dates des dernières sauvegardes ; null si ce serveur n'en fait pas. */
  backups: {
    success: string | null;
    full: string | null;
    check: string | null;
    failure: string | null;
    size_kb: number | null;
  } | null;
  assistant: {
    configured: boolean;
    /** Jetons consommés ce mois-ci par tous les espaces. */
    month: number;
    day: number;
    day_failed: number;
    last_error: string | null;
  };
  queue: { pending: number | null; failed: number };
  database_mb: number;
  documents_mb: number;
  disk_free_gb: number;
  migrations: { applied: number; pending: number };
  versions: { php: string; laravel: string };
  environment: string;
  debug: boolean;
  errors: {
    id: string;
    label: string | null;
    details: { class?: string; where?: string; route?: string } | null;
    at: string;
  }[];
  failed_jobs: { id: string; name: string; error: string; at: string }[];
}

/** Réglages publics de la plateforme. */
export interface PlatformSettings {
  registrations_open: boolean;
  support_email: string | null;
  support_phone: string | null;
  features: Record<FeatureId, FeatureState>;
}

/** Fonctions annoncées dont l'ouverture dépend du serveur (backend/config/features.php). */
export type FeatureId =
  | AiFeatureId
  /** Boutique en ligne : annoncée pour plus tard tant que Caba Market est fermé au public. */
  | 'online_store';
export type AiFeatureId =
  | 'voice_entry'
  | 'invoice_reading'
  | 'business_assistant'
  | 'document_recognition'
  | 'price_suggestions';
/** `disabled` : coupée un moment par l'administration. `coming_soon` : prévue, pas encore ouverte. */
export type FeatureState = 'available' | 'disabled' | 'coming_soon';

/** Les mêmes, avec ceux que seule l'administration connaît. */
export interface AdminPlatformSettings extends Omit<PlatformSettings, 'features'> {
  ai_enabled: boolean;
  transfer_holder: string | null;
  transfer_bank: string | null;
  transfer_account: string | null;
  transfer_note: string | null;
  market_open: boolean;
  market_review_stores: boolean;
  market_review_listings: boolean;
  market_order_hours: number;
}

/** Annonce en cours, dans la langue de la personne. */
export interface Announcement {
  id: string;
  level: 'info' | 'warning';
  title: string;
  body: string;
  /** Change quand le texte est corrigé. */
  version: number;
}
