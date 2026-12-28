import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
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
  /** Un jeton existe mais le compte n'a pas encore été relu depuis l'API. */
  isLoading: boolean;
  /** Le compte n'a pas pu être relu (réseau, panne) : la session n'est pas perdue pour autant. */
  error: unknown;
  login: (payload: LoginPayload) => Promise<User | 'two-factor'>;
  register: (payload: RegisterPayload) => Promise<{ user: User; emailQueued: boolean }>;
  /** Révoque le jeton côté serveur. Renvoie false si le serveur n'a pas pu confirmer. */
  logout: () => Promise<boolean>;
  setUser: (user: User) => void;
  refresh: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.token);

  const { data, isPending, error, refetch } = useQuery({
    ...kept(queryKeys.auth.user(), authApi.me),
    enabled: token !== null,
    retry: retryOutage,
  });
  const user = token ? (data ?? null) : null;

  const setUser = useCallback(
    (next: User) => {
      queryClient.setQueryData(queryKeys.auth.user(), next);
      void remember(queryKeys.auth.user(), next);
    },
    [queryClient]
  );

  /** Repart d'un cache vide : aucune donnée du compte précédent ne doit survivre. */
  const openSession = useCallback(
    (nextToken: string, nextUser: User, isPersonal: boolean) => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.user(), nextUser);
      // Efface ce qu'un autre compte avait gardé sur l'appareil
      useAuthStore.getState().setSession(nextToken, isPersonal);
      setUser(nextUser);
    },
    [queryClient, setUser]
  );

  const login = useCallback(
    async (payload: LoginPayload) => {
      const response = await authApi.login(payload);
      if (response.requires_two_factor) return 'two-factor' as const;
      openSession(response.token, response.user, payload.remember);
      return response.user;
    },
    [openSession]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const response = await authApi.register(payload);
      openSession(response.token, response.user, false);
      return { user: response.user, emailQueued: response.verification_email_queued };
    },
    [openSession]
  );

  const logout = useCallback(async () => {
    let revoked = true;
    try {
      await authApi.logout();
    } catch (error) {
      // 401 : le jeton était déjà révoqué
      revoked = toApiFailure(error).status === 401;
    }
    useAuthStore.getState().clearSession(true);
    useWorkspaceStore.getState().setCurrentWorkspaceId(null);
    queryClient.clear();
    return revoked;
  }, [queryClient]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isVerified: Boolean(user?.email_verified_at),
      isLoading: token !== null && isPending,
      error: token !== null && user === null ? error : null,
      login,
      register,
      logout,
      setUser,
      refresh: refetch,
    }),
    [user, token, isPending, error, login, register, logout, setUser, refetch]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
