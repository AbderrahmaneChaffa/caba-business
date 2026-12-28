import type { CustomerOption, Paginated, Sale, SaleHint, SoldLine } from '../../shared/types';
import { apiClient, sentOnce } from './apiClient';
import type { ListParams } from './catalog';

type Payload = Record<string, unknown>;

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;
const read = async <T>(workspaceId: string, path: string, params?: ListParams) =>
  (await apiClient.get<{ data: T }>(url(workspaceId, path), { params })).data.data;
/** Chaque écriture renvoie la vente à jour : stock, paiements et marge compris. */
const write = async (
  method: 'POST' | 'PUT',
  workspaceId: string,
  path: string,
  data: Payload,
  key?: string
): Promise<Sale> =>
  (
    await apiClient.request<{ data: Sale }>({
      method,
      url: url(workspaceId, `sales/${path}`),
      data,
      ...sentOnce(key),
    })
  ).data.data;

export const salesApi = {
  customerOptions: (workspaceId: string) =>
    read<CustomerOption[]>(workspaceId, 'customers/options'),
  hint: (workspaceId: string, params: ListParams) =>
    read<SaleHint>(workspaceId, 'sales/hint', params),
  ofProduct: async (workspaceId: string, productId: string) =>
    (
      await apiClient.get<Paginated<SoldLine>>(url(workspaceId, `products/${productId}/sales`), {
        params: { per_page: 10 },
      })
    ).data.data,

  setStatus: (workspaceId: string, id: string, payload: Payload) =>
    write('PUT', workspaceId, `${id}/status`, payload),
  pay: (workspaceId: string, id: string, payload: Payload, key: string) =>
    write('POST', workspaceId, `${id}/payments`, payload, key),
  cancelPayment: (workspaceId: string, id: string, paymentId: string, reason: string) =>
    write('POST', workspaceId, `${id}/payments/${paymentId}/cancel`, { reason }),
  takeBack: (workspaceId: string, id: string, payload: Payload, key: string) =>
    write('POST', workspaceId, `${id}/returns`, payload, key),
  cancelReturn: (workspaceId: string, id: string, returnId: string, reason: string) =>
    write('POST', workspaceId, `${id}/returns/${returnId}/cancel`, { reason }),
};
