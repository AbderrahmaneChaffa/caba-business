import type { MessageId } from '../shared/i18n/messages/fr';
import type { User } from '../shared/types';

/** Compte ouvert pour acheter : il ne travaille dans aucun espace. */
export const isCustomer = (user: User | null) => user?.account === 'customer';

/** Page d'accueil d'un compte connecté : l'administration de la plateforme, ses achats, ou l'espace de travail. */
export const homeOf = (user: User | null) =>
  user?.is_super_admin ? '/admin' : isCustomer(user) ? '/market/account' : '/dashboard';

export const homeLabel = (user: User | null): MessageId =>
  isCustomer(user) ? 'account.title' : 'nav.dashboard';
