import type {
  Invoice,
  InvoiceSettings,
  Paginated,
  Receivable,
  ReceivableAmounts,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

type Payload = Record<string, unknown>;

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;
const page = async <T extends object>(workspaceId: string, path: string, params: ListParams) => {
  const { data } = await apiClient.get<T>(url(workspaceId, path), { params });
  return data;
};
/** Un PDF ou une image passe par l'API, avec la session : aucune adresse publique ne le donne. */
const file = async (workspaceId: string, path: string, params?: ListParams) =>
  (await apiClient.get<Blob>(url(workspaceId, path), { params, responseType: 'blob' })).data;
const settings = async (
  method: 'GET' | 'PUT' | 'DELETE',
  workspaceId: string,
  path = '',
  data?: Payload
) =>
  (
    await apiClient.request<{ data: InvoiceSettings }>({
      method,
      url: url(workspaceId, `invoice-settings${path}`),
      data,
    })
  ).data.data;

export const invoicesApi = {
  page: (workspaceId: string, params: ListParams) =>
    page<Paginated<Invoice> & { totals: { count: number; total_amount: string } }>(
      workspaceId,
      'invoices',
      params
    ),
  receivables: (workspaceId: string, params: ListParams) =>
    page<Paginated<Receivable> & { totals: ReceivableAmounts }>(
      workspaceId,
      'customers/receivables',
      params
    ),

  /** Facture d'une vente (sale_id) ou avoir d'un retour (sale_return_id). */
  issue: async (workspaceId: string, payload: Payload) =>
    (await apiClient.post<{ data: Invoice }>(url(workspaceId, 'invoices'), payload)).data.data,
  cancel: (workspaceId: string, id: string, reason: string) =>
    apiClient.post(url(workspaceId, `invoices/${id}/cancel`), { reason }),
  send: (workspaceId: string, id: string, email: string) =>
    apiClient.post(url(workspaceId, `invoices/${id}/send`), { email }),
  pdf: (workspaceId: string, id: string) => file(workspaceId, `invoices/${id}/pdf`),
  /** Devis d'un brouillon ou bon de livraison d'une vente : ni numérotés, ni enregistrés. */
  document: (workspaceId: string, saleId: string, kind: 'quote' | 'delivery_note') =>
    file(workspaceId, `sales/${saleId}/documents/${kind}`),

  settings: (workspaceId: string) => settings('GET', workspaceId),
  saveSettings: (workspaceId: string, payload: Payload) =>
    settings('PUT', workspaceId, '', payload),
  logo: (workspaceId: string) => file(workspaceId, 'invoice-settings/logo'),
  uploadLogo: async (workspaceId: string, logo: File) => {
    const body = new FormData();
    body.append('logo', logo);
    const { data } = await apiClient.post<{ data: InvoiceSettings }>(
      url(workspaceId, 'invoice-settings/logo'),
      body,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000 }
    );
    return data.data;
  },
  removeLogo: (workspaceId: string) => settings('DELETE', workspaceId, '/logo'),
};
