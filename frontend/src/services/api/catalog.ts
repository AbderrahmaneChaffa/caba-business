import type {
  Conversion,
  CostPreview,
  Currency,
  CurrentRate,
  ExchangeRate,
  ExpenseCategory,
  Paginated,
  Product,
  ProductCategory,
  Supplier,
  SupplierOption,
  Unit,
} from '../../shared/types';
import { apiClient } from './apiClient';

type Payload = Record<string, unknown>;
export type ListParams = Record<string, string | number | undefined>;

/** Opérations communes à toutes les ressources d'un espace. */
function resource<T>(name: string) {
  const url = (workspaceId: string, id?: string) =>
    `/workspaces/${workspaceId}/${name}${id ? `/${id}` : ''}`;
  return {
    name,
    all: async (workspaceId: string) =>
      (await apiClient.get<{ data: T[] }>(url(workspaceId))).data.data,
    page: async (workspaceId: string, params: ListParams) =>
      (await apiClient.get<Paginated<T>>(url(workspaceId), { params })).data,
    get: async (workspaceId: string, id: string) =>
      (await apiClient.get<{ data: T }>(url(workspaceId, id))).data.data,
    save: async (workspaceId: string, id: string | undefined, payload: Payload) =>
      (
        await apiClient.request<{ data: T }>({
          method: id ? 'PUT' : 'POST',
          url: url(workspaceId, id),
          data: payload,
        })
      ).data.data,
    remove: (workspaceId: string, id: string) => apiClient.delete(url(workspaceId, id)),
  };
}

export const catalogApi = {
  currencies: resource<Currency>('currencies'),
  units: resource<Unit>('units'),
  categories: resource<ProductCategory>('categories'),
  expenseCategories: resource<ExpenseCategory>('expense-categories'),
  exchangeRates: resource<ExchangeRate>('exchange-rates'),
  suppliers: resource<Supplier>('suppliers'),
  products: resource<Product>('products'),

  supplierOptions: async (workspaceId: string) =>
    (
      await apiClient.get<{ data: SupplierOption[] }>(
        `/workspaces/${workspaceId}/suppliers/options`
      )
    ).data.data,
  currentRates: async (workspaceId: string, date: string) =>
    (
      await apiClient.get<{ data: CurrentRate[]; meta: { date: string; base_currency: string } }>(
        `/workspaces/${workspaceId}/exchange-rates/current`,
        { params: { date } }
      )
    ).data,
  convert: async (
    workspaceId: string,
    params: { amount: string; from: string; to: string; date: string }
  ) =>
    (
      await apiClient.get<{ data: Conversion }>(
        `/workspaces/${workspaceId}/exchange-rates/convert`,
        { params }
      )
    ).data.data,
  costPreview: async (workspaceId: string, productId: string, payload: Payload) =>
    (
      await apiClient.post<{ data: CostPreview }>(
        `/workspaces/${workspaceId}/products/${productId}/cost-preview`,
        payload
      )
    ).data.data,
};
