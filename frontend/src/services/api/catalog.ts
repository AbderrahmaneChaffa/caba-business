import type {
  AllocationPreview,
  AttachedDocument,
  Conversion,
  CostPreview,
  CostVersion,
  Currency,
  CurrencyExchange,
  Customer,
  CurrentRate,
  ExchangeRate,
  ExchangeSummary,
  Expense,
  ExpenseCategory,
  LandedCostReport,
  Paginated,
  PaymentMethod,
  Product,
  ProductCategory,
  Purchase,
  PurchaseItem,
  PurchaseReference,
  RateSuggestion,
  Sale,
  Supplier,
  SupplierOption,
  Trip,
  TripOption,
  TripStatus,
  TripSummary,
  Unit,
} from '../../shared/types';
import { apiClient, sentOnce } from './apiClient';

type Payload = Record<string, unknown>;
export type ListParams = Record<string, string | number | undefined>;

const read = async <T>(url: string, params?: ListParams) =>
  (await apiClient.get<{ data: T }>(url, { params })).data.data;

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
    save: async (workspaceId: string, id: string | undefined, payload: Payload, key?: string) =>
      (
        await apiClient.request<{ data: T }>({
          method: id ? 'PUT' : 'POST',
          url: url(workspaceId, id),
          data: payload,
          ...sentOnce(key),
        })
      ).data.data,
    remove: (workspaceId: string, id: string) => apiClient.delete(url(workspaceId, id)),
  };
}

export const RECENT_PRODUCTS = 500;

export const catalogApi = {
  currencies: resource<Currency>('currencies'),
  units: resource<Unit>('units'),
  categories: resource<ProductCategory>('categories'),
  expenseCategories: resource<ExpenseCategory>('expense-categories'),
  exchangeRates: resource<ExchangeRate>('exchange-rates'),
  suppliers: resource<Supplier>('suppliers'),
  products: resource<Product>('products'),
  trips: resource<Trip>('trips'),
  currencyExchanges: resource<CurrencyExchange>('currency-exchanges'),
  paymentMethods: resource<PaymentMethod>('payment-methods'),
  purchases: resource<Purchase>('purchases'),
  expenses: resource<Expense>('expenses'),
  customers: resource<Customer>('customers'),
  sales: resource<Sale>('sales'),

  supplierOptions: async (workspaceId: string) =>
    (
      await apiClient.get<{ data: SupplierOption[] }>(
        `/workspaces/${workspaceId}/suppliers/options`
      )
    ).data.data,
  productOptions: (workspaceId: string, search: string) =>
    read<Product[]>(`/workspaces/${workspaceId}/products/options`, { search }),
  /** Produits les plus récemment achetés ou ajoutés, à garder sur l'appareil. */
  recentProducts: (workspaceId: string) =>
    read<Product[]>(`/workspaces/${workspaceId}/products/options`, { recent: RECENT_PRODUCTS }),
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

  tripOptions: (workspaceId: string) =>
    read<TripOption[]>(`/workspaces/${workspaceId}/trips/options`),
  setTripStatus: async (workspaceId: string, id: string, status: TripStatus) =>
    (
      await apiClient.put<{ data: Trip }>(`/workspaces/${workspaceId}/trips/${id}/status`, {
        status,
      })
    ).data.data,

  tripSummary: (workspaceId: string, id: string) =>
    read<TripSummary>(`/workspaces/${workspaceId}/trips/${id}/summary`),
  landedCost: (workspaceId: string, of: 'purchases' | 'trips', id: string) =>
    read<LandedCostReport>(`/workspaces/${workspaceId}/${of}/${id}/landed-cost`),
  costVersions: (workspaceId: string, purchaseId: string, itemId: string) =>
    read<CostVersion[]>(
      `/workspaces/${workspaceId}/purchases/${purchaseId}/items/${itemId}/landed-costs`
    ),

  setPurchaseStatus: async (workspaceId: string, id: string, payload: Payload) =>
    (
      await apiClient.put<{ data: Purchase }>(
        `/workspaces/${workspaceId}/purchases/${id}/status`,
        payload
      )
    ).data.data,
  payPurchase: async (workspaceId: string, id: string, payload: Payload, key: string) =>
    (
      await apiClient.post<{ data: Purchase }>(
        `/workspaces/${workspaceId}/purchases/${id}/payments`,
        payload,
        sentOnce(key)
      )
    ).data.data,
  cancelPurchasePayment: async (
    workspaceId: string,
    id: string,
    paymentId: string,
    reason: string
  ) =>
    (
      await apiClient.post<{ data: Purchase }>(
        `/workspaces/${workspaceId}/purchases/${id}/payments/${paymentId}/cancel`,
        { reason }
      )
    ).data.data,
  /** Approbation, refus, annulation ou répartition d'une dépense. */
  updateExpense: async (
    workspaceId: string,
    id: string,
    action: 'approve' | 'reject' | 'cancel' | 'allocation',
    payload: Payload = {}
  ) =>
    (
      await apiClient.put<{ data: Expense }>(
        `/workspaces/${workspaceId}/expenses/${id}/${action}`,
        payload
      )
    ).data.data,
  previewAllocation: async (workspaceId: string, payload: Payload) =>
    (
      await apiClient.post<{ data: AllocationPreview }>(
        `/workspaces/${workspaceId}/expenses/allocation-preview`,
        payload
      )
    ).data.data,
  /** Prix obtenus pour un produit, avec les achats auxquels ils appartiennent. */
  priceHistory: async (workspaceId: string, productId: string) =>
    (
      await apiClient.get<
        Paginated<PurchaseItem & { purchase_id: string }> & {
          purchases: Record<string, PurchaseReference>;
        }
      >(`/workspaces/${workspaceId}/products/${productId}/purchases`, { params: { per_page: 10 } })
    ).data,

  exchangeSummary: (workspaceId: string, params: ListParams) =>
    read<ExchangeSummary[]>(`/workspaces/${workspaceId}/currency-exchanges/summary`, params),
  cancelExchange: async (workspaceId: string, id: string, reason: string) =>
    (
      await apiClient.post<{ data: CurrencyExchange }>(
        `/workspaces/${workspaceId}/currency-exchanges/${id}/cancel`,
        { reason }
      )
    ).data.data,
  suggestRate: (workspaceId: string, params: ListParams) =>
    read<RateSuggestion>(`/workspaces/${workspaceId}/exchange-rates/suggest`, params),
};

/** Fiches qui acceptent des pièces jointes. */
export type DocumentOwner = 'trips' | 'purchases' | 'expenses';

const documentsUrl = (workspaceId: string, owner: DocumentOwner, id: string) =>
  `/workspaces/${workspaceId}/${owner}/${id}/documents`;

export const documentApi = {
  list: (workspaceId: string, owner: DocumentOwner, id: string) =>
    read<AttachedDocument[]>(documentsUrl(workspaceId, owner, id)),
  upload: (workspaceId: string, owner: DocumentOwner, id: string, file: File, type: string) => {
    const body = new FormData();
    body.append('file', file);
    body.append('type', type);
    return apiClient.post(documentsUrl(workspaceId, owner, id), body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    });
  },
  /** Le fichier passe par l'API, avec la session : aucune adresse publique ne le donne. */
  file: async (workspaceId: string, owner: DocumentOwner, id: string, documentId: string) =>
    (
      await apiClient.get<Blob>(`${documentsUrl(workspaceId, owner, id)}/${documentId}/file`, {
        responseType: 'blob',
      })
    ).data,
  remove: (workspaceId: string, owner: DocumentOwner, id: string, documentId: string) =>
    apiClient.delete(`${documentsUrl(workspaceId, owner, id)}/${documentId}`),
};
