import type { Notice, NoticeChoice, Paginated } from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

const url = (workspaceId: string, path = '') => `/workspaces/${workspaceId}/notifications${path}`;

export type NoticePage = Omit<Paginated<Notice>, 'totals'> & { unread: number };

/** Notifications du membre connecté, et de lui seul. */
export const notificationsApi = {
  page: async (workspaceId: string, params: ListParams) =>
    (await apiClient.get<NoticePage>(url(workspaceId), { params })).data,
  unread: async (workspaceId: string) =>
    (await apiClient.get<{ data: { unread: number } }>(url(workspaceId, '/count'))).data.data
      .unread,
  /** Sans identifiant : toutes. */
  read: (workspaceId: string, id?: string) =>
    apiClient.put(url(workspaceId, id ? `/${id}/read` : '/read')),
  choices: async (workspaceId: string) =>
    (await apiClient.get<{ data: NoticeChoice[] }>(url(workspaceId, '/preferences'))).data.data,
  saveChoices: async (workspaceId: string, choices: NoticeChoice[]) =>
    (
      await apiClient.put<{ data: NoticeChoice[] }>(url(workspaceId, '/preferences'), {
        preferences: choices.map(({ event, app, email }) => ({ event, app, email })),
      })
    ).data.data,
};
