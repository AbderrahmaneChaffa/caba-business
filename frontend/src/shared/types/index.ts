import type { Margin } from './sales';

export * from './admin';
export * from './assistant';
export * from './catalog';
export * from './inventory';
export * from './market';
export * from './marketAdmin';
export * from './invoices';
export * from './notifications';
export * from './profitability';
export * from './reports';
export * from './sales';
export * from './team';

/** Réponse de GET /user. */
export interface User {
  id: string;
  name: string;
  email: string;
  email_verified_at: string | null;
  avatar: string | null;
  phone: string | null;
  locale: string;
  timezone: string;
  is_active: boolean;
  last_login_at: string | null;
  two_factor_enabled: boolean;
  /** Administre la plateforme. Ce droit ne vient d'aucun espace. */
  is_super_admin: boolean;
  /** « customer » : ouvert pour acheter sur Caba Market. Aucun droit n'en dépend. */
  account: 'merchant' | 'customer';
  current_workspace: { id: string; name: string; slug: string } | null;
}

/** Élément de GET /workspaces. */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  status: 'active' | 'trial' | 'suspended' | 'cancelled';
  trial_ends_at: string | null;
  role: string | null;
  is_owner: boolean;
  /** Pour n'afficher que les actions possibles. L'API vérifie chaque requête. */
  permissions: string[];
  /** « read_only » : essai fini ou période impayée, tout se lit et s'exporte. « closed » : suspendu. */
  access: 'full' | 'read_only' | 'closed';
  /** Période payée finie : dernier jour pour régler sans passer en lecture seule. */
  grace_ends_at: string | null;
  /** Fonctions comprises dans l'offre. */
  features: string[];
  default_currency: string;
  default_locale: string;
  timezone: string;
}

/** Élément de GET /plans. */
export interface Plan {
  slug: string;
  name: string;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  trial_days: number;
  limits: Record<string, number>;
  features: Record<string, boolean>;
}

export interface DashboardTotal {
  count: number;
  /** Montant décimal exact. */
  total: string;
}

/** Réponse de GET /workspaces/{id}/dashboard. */
export interface Dashboard {
  currency: string;
  overview: {
    revenue: DashboardTotal;
    purchases: DashboardTotal;
    expenses: DashboardTotal;
    /** Reste à encaisser sur les ventes confirmées. */
    receivable: DashboardTotal;
    /** Null sans accès aux coûts de revient, ou sans vente. */
    margin: Margin | null;
  };
  /** Null sans accès aux alertes de stock ; valeur nulle sans accès aux coûts de revient. */
  stock: { low: number; value: string | null } | null;
  subscription: { plan: string; status: string; trial_ends_at: string | null } | null;
  recent_activity: {
    type: 'workspace_created' | 'member_joined' | 'trial_started' | 'subscription_started';
    label: string | null;
    at: string;
  }[];
}
export * from './subscription';
