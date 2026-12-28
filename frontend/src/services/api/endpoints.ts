import type { Dashboard, Plan, User, WorkspaceSummary } from '../../shared/types';
import { SESSION_HEADER, apiClient } from './apiClient';

export interface RegisterPayload {
  name: string;
  workspace_name?: string;
  email: string;
  password: string;
  password_confirmation: string;
  locale: string;
  timezone: string;
  /** Lien d'invitation : le compte rejoint l'espace qui l'a envoyé au lieu d'en ouvrir un. */
  invitation_token?: string;
  /** « customer » : compte pour acheter sur Caba Market, sans espace de travail. */
  account?: 'customer';
}

export interface LoginPayload {
  email: string;
  password: string;
  remember: boolean;
  /** Code de l'application, ou code de secours, demandé après le mot de passe. */
  code?: string;
}

export type LoginResponse =
  { requires_two_factor: true } | { requires_two_factor?: never; user: User };

/** À montrer une seule fois : ni la clé ni les codes de secours ne peuvent être relus ensuite. */
export interface TwoFactorSecret {
  secret: string;
  /** Adresse « otpauth: » à encoder en QR code. */
  qr_code: string;
  recovery_codes: string[];
}

export const authApi = {
  register: async (payload: RegisterPayload) =>
    (
      await apiClient.post<{ user: User; verification_email_queued: boolean }>(
        '/auth/register',
        payload
      )
    ).data,
  login: async (payload: LoginPayload) =>
    (await apiClient.post<LoginResponse>('/auth/login', payload)).data,
  /** `sessionId` : session déjà quittée ici, que le serveur n'a pas encore fermée. */
  logout: (sessionId?: string) =>
    apiClient.post(
      '/auth/logout',
      undefined,
      sessionId ? { headers: { [SESSION_HEADER]: sessionId } } : {}
    ),
  me: async () => (await apiClient.get<{ user: User }>('/user')).data.user,
  updateProfile: async (payload: Partial<Pick<User, 'name' | 'phone' | 'locale'>>) =>
    (await apiClient.put<{ user: User }>('/user', payload)).data.user,
  updatePassword: (payload: {
    current_password: string;
    password: string;
    password_confirmation: string;
  }) => apiClient.put('/user/password', payload),
  prepareTwoFactor: async (password: string) =>
    (await apiClient.post<TwoFactorSecret>('/user/two-factor', { password })).data,
  confirmTwoFactor: async (code: string) =>
    (await apiClient.post<{ user: User }>('/user/two-factor/confirm', { code })).data.user,
  disableTwoFactor: async (code: string) =>
    (await apiClient.delete<{ user: User }>('/user/two-factor', { data: { code } })).data.user,
  resendVerification: () => apiClient.post('/auth/resend-verification'),
  /** `query` : paramètres signés du lien reçu par e-mail, transmis tels quels. */
  verifyEmail: (id: string, query: string) =>
    apiClient.get(`/auth/verify-email/${encodeURIComponent(id)}?${query}`),
  forgotPassword: (email: string) => apiClient.post('/auth/forgot-password', { email }),
  resetPassword: (payload: {
    token: string;
    email: string;
    password: string;
    password_confirmation: string;
  }) => apiClient.post('/auth/reset-password', payload),
};

export const workspaceApi = {
  list: async () =>
    (await apiClient.get<{ workspaces: WorkspaceSummary[] }>('/workspaces')).data.workspaces,
  create: async (name: string) =>
    (await apiClient.post<{ workspace: { id: string } }>('/workspaces', { name })).data.workspace,
  dashboard: async (id: string) =>
    (await apiClient.get<Dashboard>(`/workspaces/${id}/dashboard`)).data,
};

export const planApi = {
  list: async () => (await apiClient.get<{ plans: Plan[] }>('/plans')).data.plans,
};
