import { QueryClient, onlineManager } from '@tanstack/react-query';
import { toApiFailure } from './errors';

// La bibliothèque se croit connectée tant qu'elle n'a pas vu la connexion tomber. Ouverte hors connexion,
// l'application enverrait donc des demandes perdues d'avance.
onlineManager.setEventListener((setOnline) => {
  const update = () => setOnline(navigator.onLine);
  update();
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
});

/** Panne passagère. Un refus de l'API (4xx) ne changera pas à la tentative suivante. */
export const retryOutage = (failureCount: number, error: unknown) => {
  const { status, code } = toApiFailure(error);
  return (status === 0 || status >= 500) && code !== 'OFFLINE' && failureCount < 2;
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 30, // 30 minutes (formerly cacheTime)
      // Limite de requêtes atteinte : la lecture reprend d'elle-même après le délai indiqué par l'API
      retry: (failureCount, error) =>
        toApiFailure(error).status === 429 ? failureCount < 3 : retryOutage(failureCount, error),
      retryDelay: (failureCount, error) => {
        const { retryAfter } = toApiFailure(error);
        return 1000 * (retryAfter ? retryAfter + 1 : 2 ** failureCount);
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});

// Query key factory for consistent key generation
export const queryKeys = {
  plans: () => ['plans'] as const,

  /** Réglages publics de la plateforme et annonces. */
  platform: (...parts: unknown[]) => ['platform', ...parts] as const,
  admin: (...parts: unknown[]) => ['admin', ...parts] as const,
  /** Pages publiques de Caba Market : rien d'un espace ne s'y trouve. */
  market: (...parts: unknown[]) => ['market', ...parts] as const,

  // Auth
  auth: {
    user: () => ['auth', 'user'] as const,
    permissions: () => ['auth', 'permissions'] as const,
  },

  // Workspaces
  workspaces: {
    all: () => ['workspaces'] as const,
    current: () => ['workspaces', 'current'] as const,
    detail: (id: string) => ['workspaces', id] as const,
    dashboard: (id: string) => ['workspaces', id, 'dashboard'] as const,
    members: (workspaceId: string) => ['workspaces', workspaceId, 'members'] as const,
    invitations: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
    roles: (workspaceId: string) => ['workspaces', workspaceId, 'roles'] as const,
    permissions: (workspaceId: string) => ['workspaces', workspaceId, 'permissions'] as const,
  },

  /**
   * Données d'un espace. L'identifiant de l'espace fait partie de la clé : après un changement
   * d'espace, rien de l'ancien ne peut être affiché depuis le cache.
   */
  business: (workspaceId: string, ...parts: unknown[]) =>
    ['workspaces', workspaceId, ...parts] as const,
} as const;
