import type {
  AdminAnnouncement,
  AdminOverview,
  AdminPlan,
  AdminPayment,
  AdminPlatformSettings,
  AdminRevenue,
  AdminSubscription,
  AdminUser,
  AdminUserDetails,
  AdminWorkspace,
  AdminWorkspaceDetails,
  Announcement,
  Paginated,
  PlatformLog,
  PlatformSettings,
  SupportAccess,
  SupportView,
  SystemState,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

interface Data<T> {
  data: T;
}
const read = async <T>(path: string) => (await apiClient.get<Data<T>>(path)).data.data;
const list =
  <T>(path: string) =>
  async (params: ListParams) =>
    (await apiClient.get<Paginated<T>>(path, { params })).data;

export type SubscriptionPayload = Pick<AdminSubscription, 'status' | 'billing_cycle'> & {
  plan_id: string;
  ends_at: string | null;
  reason: string;
};
export type PlanPayload = Omit<AdminPlan, 'id' | 'slug' | 'currency' | 'subscribers'> & {
  reason: string;
};
export type AnnouncementPayload = Omit<AdminAnnouncement, 'id' | 'state'>;

/** Administration : refusée par l'API sans le rôle SuperAdmin et un code de double authentification. */
export const adminApi = {
  overview: () => read<AdminOverview>('/admin/overview'),

  users: list<AdminUser>('/admin/users'),
  user: (id: string) => read<AdminUserDetails>(`/admin/users/${id}`),
  setUserActive: async (id: string, is_active: boolean, reason: string) =>
    (
      await apiClient.put<Data<AdminUserDetails>>(`/admin/users/${id}/status`, {
        is_active,
        reason,
      })
    ).data.data,
  sendVerification: async (id: string) =>
    (await apiClient.post<Data<AdminUserDetails>>(`/admin/users/${id}/verification`)).data.data,
  sendPasswordLink: async (id: string) =>
    (await apiClient.post<Data<AdminUserDetails>>(`/admin/users/${id}/password-link`)).data.data,
  closeSessions: async (id: string) =>
    (await apiClient.delete<Data<AdminUserDetails>>(`/admin/users/${id}/sessions`)).data.data,
  resetTwoFactor: async (id: string, reason: string) =>
    (
      await apiClient.delete<Data<AdminUserDetails>>(`/admin/users/${id}/two-factor`, {
        data: { reason },
      })
    ).data.data,

  workspaces: list<AdminWorkspace>('/admin/workspaces'),
  workspace: (id: string) => read<AdminWorkspaceDetails>(`/admin/workspaces/${id}`),
  setWorkspaceStatus: async (
    id: string,
    status: 'active' | 'suspended' | 'cancelled',
    reason: string
  ) =>
    (
      await apiClient.put<Data<AdminWorkspaceDetails>>(`/admin/workspaces/${id}/status`, {
        status,
        reason,
      })
    ).data.data,
  requestSupport: (id: string, reason: string) =>
    apiClient.post(`/admin/workspaces/${id}/support`, { reason }),
  supportView: (id: string) => read<SupportView>(`/admin/workspaces/${id}/support`),
  closeSupport: (id: string) => apiClient.delete(`/admin/workspaces/${id}/support`),

  subscriptions: list<AdminSubscription>('/admin/subscriptions'),
  updateSubscription: (id: string, payload: SubscriptionPayload) =>
    apiClient.put(`/admin/subscriptions/${id}`, payload),

  payments: list<AdminPayment>('/admin/payments'),
  revenue: () => read<AdminRevenue>('/admin/payments/revenue'),
  proof: async (id: string) =>
    (await apiClient.get<Blob>(`/admin/payments/${id}/proof`, { responseType: 'blob' })).data,
  approvePayment: (id: string, received_amount: string, note: string | null) =>
    apiClient.put(`/admin/payments/${id}/approve`, { received_amount, note }),
  rejectPayment: (id: string, reason: string) =>
    apiClient.put(`/admin/payments/${id}/reject`, { reason }),

  plans: () => read<AdminPlan[]>('/admin/plans'),
  updatePlan: (id: string, payload: PlanPayload) => apiClient.put(`/admin/plans/${id}`, payload),

  announcements: () => read<AdminAnnouncement[]>('/admin/announcements'),
  saveAnnouncement: (id: string | undefined, payload: AnnouncementPayload) =>
    id
      ? apiClient.put(`/admin/announcements/${id}`, payload)
      : apiClient.post('/admin/announcements', payload),
  removeAnnouncement: (id: string) => apiClient.delete(`/admin/announcements/${id}`),

  logs: list<PlatformLog>('/admin/logs'),
  system: () => read<SystemState>('/admin/system'),
  retryJob: async (id: string) =>
    (await apiClient.post<Data<SystemState>>(`/admin/system/failed-jobs/${id}/retry`)).data.data,
  settings: () => read<AdminPlatformSettings>('/admin/settings'),
  /** Seuls les réglages envoyés changent. */
  updateSettings: async (payload: Partial<AdminPlatformSettings>) =>
    (await apiClient.put<Data<AdminPlatformSettings>>('/admin/settings', payload)).data.data,
};

/** Ce que la plateforme dit aux commerçants, et ce qu'ils autorisent au support. */
export const platformApi = {
  settings: () => read<PlatformSettings>('/platform'),
  announcements: () => read<Announcement[]>('/announcements'),
  supportAccesses: (ws: string) => read<SupportAccess[]>(`/workspaces/${ws}/support-accesses`),
  decideSupport: async (ws: string, id: string, status: 'approved' | 'refused' | 'closed') =>
    (
      await apiClient.put<Data<SupportAccess[]>>(`/workspaces/${ws}/support-accesses/${id}`, {
        status,
      })
    ).data.data,
};
