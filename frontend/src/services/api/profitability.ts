import type {
  Paginated,
  PriceAdvice,
  PricedArticle,
  PriceSettings,
  ProductProfit,
  ProfitOverview,
  TripProfit,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

type Payload = Record<string, unknown>;

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;
const body = async <T>(workspaceId: string, path: string, params?: ListParams) =>
  (await apiClient.get<T>(url(workspaceId, path), { params })).data;
const read = async <T>(workspaceId: string, path: string, params?: ListParams) =>
  (await body<{ data: T }>(workspaceId, path, params)).data;
const put = async <T>(workspaceId: string, path: string, payload: Payload) =>
  (await apiClient.put<{ data: T }>(url(workspaceId, path), payload)).data.data;

export type PriceList = Paginated<PricedArticle> & {
  counts: { missing: number; loss: number; low: number };
  settings: PriceSettings;
};

/** Lecture des bénéfices et prix de vente. Seuls les prix décidés s'écrivent. */
export const profitabilityApi = {
  overview: (workspaceId: string, params: ListParams) =>
    read<ProfitOverview>(workspaceId, 'profitability', params),
  products: (workspaceId: string, params: ListParams) =>
    body<Paginated<ProductProfit>>(workspaceId, 'profitability/products', params),
  trips: (workspaceId: string, params: ListParams) =>
    body<Paginated<TripProfit>>(workspaceId, 'profitability/trips', params),
  trip: (workspaceId: string, id: string) =>
    read<TripProfit>(workspaceId, `profitability/trips/${id}`),

  prices: (workspaceId: string, params: ListParams) =>
    body<PriceList>(workspaceId, 'prices', params),
  advice: (workspaceId: string, productId: string, params: ListParams) =>
    read<PriceAdvice>(workspaceId, `products/${productId}/prices`, params),
  savePrices: (workspaceId: string, productId: string, payload: Payload) =>
    put<PriceAdvice>(workspaceId, `products/${productId}/prices`, payload),
  saveSettings: (workspaceId: string, payload: Payload) =>
    put<PriceSettings>(workspaceId, 'price-settings', payload),
};
