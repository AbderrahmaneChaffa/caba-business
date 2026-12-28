export interface TeamMember {
  id: string;
  user: { id: string; name: string; email: string; avatar: string | null };
  role: { id: string; name: string } | null;
  status: 'active' | 'inactive' | 'pending';
  joined_at: string | null;
  is_owner: boolean;
  /** Faux pour soi-même, pour le propriétaire et pour un rôle supérieur au sien. */
  can_manage: boolean;
}

/** Membres actifs et invitations en cours. `maximum` nul : pas de limite. */
export interface Seats {
  used: number;
  maximum: number | null;
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: { id: string; name: string };
  invited_by: { id: string; name: string };
  is_expired: boolean;
  expires_at: string;
}

export interface TeamRole {
  id: string;
  name: string;
  description: string | null;
  level: number;
  /** Rôle commun à toutes les entreprises, non modifiable. */
  is_system: boolean;
  members_count: number;
  /** Le membre connecté a au moins les droits de ce rôle. */
  can_assign: boolean;
  /** Noms des permissions. */
  permissions: string[];
}

export interface TeamPermission {
  id: string;
  name: string;
}

export const ACTIVITY_TYPES = [
  'trip',
  'purchase',
  'payment',
  'expense',
  'exchange',
  'rate',
  'customer',
  'sale',
  'salePayment',
  'saleReturn',
  'invoice',
  'price',
  'reception',
  'adjustment',
  'transfer',
  'warehouse',
  'supplier',
  'product',
  'document',
  'category',
  'unit',
  'currency',
  'paymentMethod',
  'member',
  'invitation',
  'role',
  'workspace',
  'subscription',
  'subscriptionPayment',
  'report',
  'store',
  'listing',
] as const;

export interface Activity {
  id: string;
  type: (typeof ACTIVITY_TYPES)[number];
  event: 'created' | 'updated' | 'deleted' | 'exported';
  /** Code ou nom de ce qui a changé. */
  label: string | null;
  user: { id: string; name: string } | null;
  at: string;
}

/** Ce qu'une personne invitée voit avant d'avoir un compte. */
export interface PublicInvitation {
  email: string;
  workspace: string;
  role: string;
  invited_by: string;
  expires_at: string;
  has_account: boolean;
}

export interface WorkspaceDetails {
  id: string;
  name: string;
  description: string | null;
  default_currency: string;
  default_locale: string;
  timezone: string;
  owner: { id: string; name: string; email: string } | null;
}
