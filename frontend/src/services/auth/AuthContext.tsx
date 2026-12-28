import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DeviceError,
  authApi,
  queryKeys,
  retryOutage,
  toApiFailure,
  type LoginPayload,
  type RegisterPayload,
} from '../api';
import { kept, remember } from '../offline/kept';
import { useAuthStore } from '../../store/authStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { User } from '../../shared/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isVerified: boolean;
  /** Une session existe mais le compte n'a pas encore été relu depuis l'API. */
  isLoading: boolean;
  /** Le compte n'a pas pu être relu (réseau, panne) : la session n'est pas perdue pour autant. */
  error: unknown;
  login: (payload: LoginPayload) => Promise<User | 'two-factor'>;
  register: (payload: RegisterPayload) => Promise<{ user: User; emailQueued: boolean }>;
  /** Ferme la session côté serveur. Renvoie false si le serveur n'a pas pu confirmer. */
  logout: () => Promise<boolean>;
  setUser: (user: User) => void;
  refresh: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/**
 * Session quittée sans que le serveur ait répondu. Son cookie est toujours là, et la page ne peut pas
 * l'effacer : la fermeture est redemandée jusqu'à une réponse.
 */
const UNFINISHED_LOGOUT = 'caba-logout';

async function finishLogout() {
  const sessionId = localStorage.getItem(UNFINISHED_LOGOUT);
  if (!sessionId || !navigator.onLine) return;
  localStorage.removeItem(UNFINISHED_LOGOUT);
  try {
    await authApi.logout(sessionId);
  } catch (error) {
    // Un refus suffit : cette session est déjà fermée, ou une autre a pris sa place
    const { status } = toApiFailure(error);
    if (status === 0 || status >= 500) localStorage.setItem(UNFINISHED_LOGOUT, sessionId);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionId = useAuthStore((state) => state.sessionId);

  const { data, isPending, error, refetch } = useQuery({
    ...kept(queryKeys.auth.user(), authApi.me),
    enabled: sessionId !== null,
    retry: retryOutage,
  });
  const user = sessionId ? (data ?? null) : null;

  useEffect(() => {
    void finishLogout();
    window.addEventListener('online', finishLogout);
    return () => window.removeEventListener('online', finishLogout);
  }, []);

  const setUser = useCallback(
    (next: User) => {
      queryClient.setQueryData(queryKeys.auth.user(), next);
      void remember(queryKeys.auth.user(), next);
    },
    [queryClient]
  );

  /** Repart d'un cache vide : aucune donnée du compte précédent ne doit survivre. */
  const openSession = useCallback(
    (nextUser: User) => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.user(), nextUser);
      // Efface ce qu'un autre compte avait gardé sur l'appareil
      if (!useAuthStore.getState().openSession()) throw new DeviceError('COOKIES_BLOCKED');
      setUser(nextUser);
    },
    [queryClient, setUser]
  );

  const login = useCallback(
    async (payload: LoginPayload) => {
      const response = await authApi.login(payload);
      if (response.requires_two_factor) return 'two-factor' as const;
      openSession(response.user);
      return response.user;
    },
    [openSession]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const response = await authApi.register(payload);
      openSession(response.user);
      return { user: response.user, emailQueued: response.verification_email_queued };
    },
    [openSession]
  );

  const logout = useCallback(async () => {
    const { sessionId: closing, clearSession } = useAuthStore.getState();
    let revoked = true;
    try {
      await authApi.logout();
    } catch (error) {
      // 401 : la session était déjà fermée
      revoked = toApiFailure(error).status === 401;
    }
    if (!revoked && closing) localStorage.setItem(UNFINISHED_LOGOUT, closing);
    clearSession(true);
    useWorkspaceStore.getState().setCurrentWorkspaceId(null);
    queryClient.clear();
    return revoked;
  }, [queryClient]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isVerified: Boolean(user?.email_verified_at),
      isLoading: sessionId !== null && isPending,
      error: sessionId !== null && user === null ? error : null,
      login,
      register,
      logout,
      setUser,
      refresh: refetch,
    }),
    [user, sessionId, isPending, error, login, register, logout, setUser, refetch]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
