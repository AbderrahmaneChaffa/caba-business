import { QueryClient } from '@tanstack/react-query';
import { toApiFailure } from './errors';

/** Panne passagère. Un refus de l'API (4xx) ne changera pas à la tentative suivante. */
export const retryOutage = (failureCount: number, error: unknown) => {
  const { status } = toApiFailure(error);
  return (status === 0 || status >= 500) && failureCount < 2;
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
