import type {
  Activity,
  Paginated,
  PublicInvitation,
  Seats,
  TeamInvitation,
  TeamMember,
  TeamPermission,
  TeamRole,
  WorkspaceDetails,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

const base = (workspaceId: string) => `/workspaces/${workspaceId}`;

export interface RolePayload {
  name: string;
  description: string | null;
  /** Identifiants des permissions. */
  permissions: string[];
}

export const teamApi = {
  members: async (ws: string) =>
    (await apiClient.get<{ members: TeamMember[]; seats: Seats }>(`${base(ws)}/members`)).data,
  updateMember: (
    ws: string,
    id: string,
    payload: { role_id?: string; status?: 'active' | 'inactive' }
  ) => apiClient.put(`${base(ws)}/members/${id}`, payload),
  removeMember: (ws: string, id: string) => apiClient.delete(`${base(ws)}/members/${id}`),

  invitations: async (ws: string) =>
    (await apiClient.get<{ invitations: TeamInvitation[] }>(`${base(ws)}/invitations`)).data
      .invitations,
  invite: (ws: string, payload: { email: string; role_id: string }) =>
    apiClient.post(`${base(ws)}/invitations`, payload),
  resendInvitation: (ws: string, id: string) =>
    apiClient.post(`${base(ws)}/invitations/${id}/resend`),
  cancelInvitation: (ws: string, id: string) => apiClient.delete(`${base(ws)}/invitations/${id}`),

  roles: async (ws: string) =>
    (await apiClient.get<{ roles: TeamRole[] }>(`${base(ws)}/roles`)).data.roles,
  permissions: async (ws: string) =>
    Object.values(
      (
        await apiClient.get<{ permissions: Record<string, TeamPermission[]> }>(
          `${base(ws)}/permissions`
        )
      ).data.permissions
    ).flat(),
  saveRole: (ws: string, id: string | undefined, payload: RolePayload) =>
    id
      ? apiClient.put(`${base(ws)}/roles/${id}`, payload)
      : apiClient.post(`${base(ws)}/roles`, payload),
  removeRole: (ws: string, id: string) => apiClient.delete(`${base(ws)}/roles/${id}`),

  activity: async (ws: string, params: ListParams) =>
    (await apiClient.get<Paginated<Activity>>(`${base(ws)}/activity`, { params })).data,

  workspace: async (ws: string) =>
    (await apiClient.get<{ workspace: WorkspaceDetails }>(base(ws))).data.workspace,
  updateWorkspace: (
    ws: string,
    payload: Pick<WorkspaceDetails, 'name' | 'description' | 'default_locale' | 'timezone'>
  ) => apiClient.put(base(ws), payload),
};

/** Lien reçu par e-mail : lisible sans compte. */
export const invitationApi = {
  show: async (token: string) =>
    (await apiClient.get<{ data: PublicInvitation }>(`/invitations/${encodeURIComponent(token)}`))
      .data.data,
  accept: async (token: string) =>
    (
      await apiClient.post<{ data: { workspace_id: string } }>(
        `/invitations/${encodeURIComponent(token)}/accept`
      )
    ).data.data.workspace_id,
};
