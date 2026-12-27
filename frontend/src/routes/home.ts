import type { User } from '../shared/types';

/** Page d'accueil d'un compte connecté : l'administration de la plateforme, ou l'espace de travail. */
export const homeOf = (user: User | null) => (user?.is_super_admin ? '/admin' : '/dashboard');
