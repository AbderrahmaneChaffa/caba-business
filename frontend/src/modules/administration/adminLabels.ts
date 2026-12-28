import { isMessage } from '../../shared/i18n/catalog';
import type { MessageId } from '../../shared/i18n/messages/fr';
import type { SubscriptionStatus, WorkspaceStatus } from '../../shared/types';

export const WORKSPACE_BADGES: Record<WorkspaceStatus, string> = {
  active: 'badge-success',
  trial: 'badge-primary',
  suspended: 'badge-destructive',
  cancelled: 'badge-secondary',
};
export const SUBSCRIPTION_BADGES: Record<SubscriptionStatus, string> = {
  active: 'badge-success',
  trial: 'badge-primary',
  past_due: 'badge-warning',
  cancelled: 'badge-secondary',
  expired: 'badge-secondary',
};

/** Traduction d'un nom reçu de l'API ; un nom encore inconnu ici s'affiche tel quel. */
export const labelFor = (
  t: (id: MessageId) => string,
  prefix:
    | 'admin.event'
    | 'admin.limit'
    | 'admin.feature'
    | 'trip.status'
    | 'purchase.status'
    | 'expense.status'
    | 'activity.type',
  name: string
) => {
  const id = `${prefix}.${name}`;
  return isMessage(id) ? t(id) : name;
};
