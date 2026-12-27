import type { AssistantAnswer, AssistantStatus, AssistantUsage } from '../../shared/types';
import { apiClient } from './apiClient';

const url = (workspaceId: string, path = '') => `/workspaces/${workspaceId}/assistant${path}`;
/** Le serveur retente lui-même un service lent, jusqu'à 75 secondes. */
const timeout = 120_000;

/** L'assistant propose : aucune de ces routes n'enregistre quoi que ce soit. */
export const assistantApi = {
  status: async (workspaceId: string) =>
    (await apiClient.get<{ data: AssistantStatus }>(url(workspaceId))).data.data,
  usage: async (workspaceId: string) =>
    (await apiClient.get<{ data: AssistantUsage }>(url(workspaceId, '/usage'))).data.data,
  readText: async (
    workspaceId: string,
    payload: { text: string; source: 'text' | 'voice' },
    signal: AbortSignal
  ) =>
    (
      await apiClient.post<{ data: AssistantAnswer }>(url(workspaceId, '/text'), payload, {
        timeout,
        signal,
      })
    ).data.data,
  readDocument: async (
    workspaceId: string,
    document: { kind: 'purchase' | 'expense'; pages: Blob[]; checksum: string | null },
    signal: AbortSignal
  ) => {
    const body = new FormData();
    body.append('kind', document.kind);
    if (document.checksum) body.append('checksum', document.checksum);
    document.pages.forEach((page, index) => body.append('pages[]', page, `page-${index + 1}.jpg`));
    return (
      await apiClient.post<{ data: AssistantAnswer }>(url(workspaceId, '/document'), body, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout,
        signal,
      })
    ).data.data;
  },
};
