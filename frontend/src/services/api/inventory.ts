import type {
  Paginated,
  ProductStock,
  PurchaseReception,
  StockBatch,
  StockLevel,
  StockMovement,
  StockTransfer,
  StockValuation,
  Warehouse,
} from '../../shared/types';
import { apiClient, sentOnce } from './apiClient';
import type { ListParams } from './catalog';

type Payload = Record<string, unknown>;

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;
const body = async <T>(workspaceId: string, path: string, params?: ListParams) =>
  (await apiClient.get<T>(url(workspaceId, path), { params })).data;
const read = async <T>(workspaceId: string, path: string) =>
  (await body<{ data: T }>(workspaceId, path)).data;

export type StockPage = Omit<Paginated<StockLevel>, 'totals'> & {
  /** « value_dzd » est absente pour un rôle qui ne voit pas les coûts. */
  totals: { in_stock: number; low: number; value_dzd?: string };
};

export const inventoryApi = {
  levels: (workspaceId: string, params: ListParams) =>
    body<StockPage>(workspaceId, 'inventory/stock', params),
  product: (workspaceId: string, productId: string) =>
    read<ProductStock>(workspaceId, `inventory/stock/${productId}`),
  batches: (workspaceId: string, params: ListParams) =>
    body<Paginated<StockBatch>>(workspaceId, 'inventory/batches', params),
  movements: (workspaceId: string, params: ListParams) =>
    body<Paginated<StockMovement>>(workspaceId, 'inventory/movements', params),
  valuation: (workspaceId: string) => read<StockValuation>(workspaceId, 'inventory/valuation'),

  adjust: (workspaceId: string, payload: Payload, key: string) =>
    apiClient.post(url(workspaceId, 'inventory/adjustments'), payload, sentOnce(key)),

  transfers: (workspaceId: string, params: ListParams) =>
    body<Paginated<StockTransfer>>(workspaceId, 'inventory/transfers', params),
  transfer: (workspaceId: string, payload: Payload, key: string) =>
    apiClient.post(url(workspaceId, 'inventory/transfers'), payload, sentOnce(key)),
  receiveTransfer: (workspaceId: string, id: string, received_date: string) =>
    apiClient.put(url(workspaceId, `inventory/transfers/${id}/receive`), { received_date }),
  cancelTransfer: (workspaceId: string, id: string) =>
    apiClient.put(url(workspaceId, `inventory/transfers/${id}/cancel`)),

  warehouses: (workspaceId: string) => read<Warehouse[]>(workspaceId, 'warehouses'),
  saveWarehouse: (workspaceId: string, id: string | undefined, payload: Payload) =>
    apiClient.request({
      method: id ? 'PUT' : 'POST',
      url: url(workspaceId, id ? `warehouses/${id}` : 'warehouses'),
      data: payload,
    }),
  removeWarehouse: (workspaceId: string, id: string) =>
    apiClient.delete(url(workspaceId, `warehouses/${id}`)),

  receptions: (workspaceId: string, purchaseId: string) =>
    read<PurchaseReception[]>(workspaceId, `purchases/${purchaseId}/receptions`),
  receive: (workspaceId: string, purchaseId: string, payload: Payload, key: string) =>
    apiClient.post(url(workspaceId, `purchases/${purchaseId}/receptions`), payload, sentOnce(key)),
  cancelReception: (workspaceId: string, purchaseId: string, id: string, reason: string) =>
    apiClient.post(url(workspaceId, `purchases/${purchaseId}/receptions/${id}/cancel`), { reason }),
};
