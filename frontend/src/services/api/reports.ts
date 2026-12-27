import type { ReportInfo, ReportView } from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

export type ReportFormat = 'xlsx' | 'pdf';

const url = (workspaceId: string, path = '') => `/workspaces/${workspaceId}/reports${path}`;
/** Plusieurs milliers de lignes se préparent en quelques secondes. */
const file = async (address: string, params?: ListParams) =>
  (await apiClient.get<Blob>(address, { params, responseType: 'blob', timeout: 120_000 })).data;

/** Lecture seule. L'API vérifie pour chaque rapport ce que le membre peut voir. */
export const reportsApi = {
  list: async (workspaceId: string) =>
    (await apiClient.get<{ data: ReportInfo[] }>(url(workspaceId))).data.data,
  view: async (workspaceId: string, report: string, params: ListParams) =>
    (await apiClient.get<ReportView>(url(workspaceId, `/${report}`), { params })).data,
  export: (workspaceId: string, report: string, format: ReportFormat, params: ListParams) =>
    file(url(workspaceId, `/${report}/export`), { ...params, format }),
  /** Tous les rapports du membre dans un seul classeur. */
  exportAll: (workspaceId: string) => file(url(workspaceId, '/export')),
};
