import type {
  ListedProduct,
  Listing,
  ListingDetails,
  MarketOrder,
  OrderGroup,
  Paginated,
  ProductPhoto,
  StoreAction,
  StoreState,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

type Payload = Record<string, unknown>;
type ListingPage = { data: ListingDetails; product: ListedProduct };

const url = (workspaceId: string, path: string) => `/workspaces/${workspaceId}/${path}`;
const store = async (request: Promise<{ data: { data: StoreState } }>) => (await request).data.data;
const photos = async (request: Promise<{ data: { data: ProductPhoto[] } }>) =>
  (await request).data.data;

/** Une photo de téléphone sur une connexion lente. */
const upload = <T>(path: string, file: Blob) => {
  const body = new FormData();
  body.append('file', file, 'photo.webp');
  return apiClient.post<T>(path, body, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
};

/** Boutique en ligne et annonces d'un espace. */
export const storeApi = {
  get: (workspaceId: string) => store(apiClient.get(url(workspaceId, 'store'))),
  save: (workspaceId: string, payload: Payload) =>
    store(apiClient.put(url(workspaceId, 'store'), payload)),
  saveRates: (workspaceId: string, rates: Payload[]) =>
    store(apiClient.put(url(workspaceId, 'store/rates'), { rates })),
  setStatus: (workspaceId: string, action: StoreAction) =>
    store(apiClient.put(url(workspaceId, 'store/status'), { action })),
  sendImage: (workspaceId: string, image: 'logo' | 'banner', file: Blob) =>
    store(upload(url(workspaceId, `store/images/${image}`), file)),
  removeImage: (workspaceId: string, image: 'logo' | 'banner') =>
    store(apiClient.delete(url(workspaceId, `store/images/${image}`))),
};

export const listingsApi = {
  page: async (workspaceId: string, params: ListParams) =>
    (
      await apiClient.get<
        Paginated<Listing> & { meta: { statuses: Partial<Record<Listing['status'], number>> } }
      >(url(workspaceId, 'store/listings'), { params })
    ).data,
  candidates: async (workspaceId: string, search: string) =>
    (
      await apiClient.get<{ data: Listing['product'][] }>(
        url(workspaceId, 'store/listings/candidates'),
        { params: { search } }
      )
    ).data.data,
  get: async (workspaceId: string, id: string) =>
    (await apiClient.get<ListingPage>(url(workspaceId, `store/listings/${id}`))).data,
  /** « data » est nul tant que le produit n'a pas d'annonce. */
  ofProduct: async (workspaceId: string, productId: string) =>
    (
      await apiClient.get<{ data: ListingDetails | null; product: ListedProduct }>(
        url(workspaceId, `products/${productId}/listing`)
      )
    ).data,
  save: async (workspaceId: string, id: string | undefined, payload: Payload) =>
    (
      await apiClient.request<ListingPage>({
        method: id ? 'PUT' : 'POST',
        url: url(workspaceId, `store/listings${id ? `/${id}` : ''}`),
        data: payload,
      })
    ).data,
  setStatus: async (workspaceId: string, id: string, action: 'publish' | 'pause') =>
    (await apiClient.put<ListingPage>(url(workspaceId, `store/listings/${id}/status`), { action }))
      .data,
  remove: (workspaceId: string, id: string) =>
    apiClient.delete(url(workspaceId, `store/listings/${id}`)),
};

export const photosApi = {
  list: (workspaceId: string, productId: string) =>
    photos(apiClient.get(url(workspaceId, `products/${productId}/images`))),
  add: (workspaceId: string, productId: string, file: Blob) =>
    photos(upload(url(workspaceId, `products/${productId}/images`), file)),
  reorder: (workspaceId: string, productId: string, order: string[]) =>
    photos(apiClient.put(url(workspaceId, `products/${productId}/images`), { order })),
  remove: (workspaceId: string, productId: string, id: string) =>
    photos(apiClient.delete(url(workspaceId, `products/${productId}/images/${id}`))),
};

const order = async (request: Promise<{ data: { data: MarketOrder } }>) =>
  (await request).data.data;

/** Commandes de Caba Market reçues par la boutique. */
export const ordersApi = {
  page: async (workspaceId: string, params: ListParams) =>
    (
      await apiClient.get<Paginated<MarketOrder> & { counts: Record<OrderGroup, number> }>(
        url(workspaceId, 'store/orders'),
        { params }
      )
    ).data,
  get: (workspaceId: string, id: string) =>
    order(apiClient.get(url(workspaceId, `store/orders/${id}`))),
  setStatus: (workspaceId: string, id: string, payload: Payload) =>
    order(apiClient.put(url(workspaceId, `store/orders/${id}/status`), payload)),
  saveParcel: (workspaceId: string, id: string, payload: Payload) =>
    order(apiClient.put(url(workspaceId, `store/orders/${id}/parcel`), payload)),
  answerClaim: (workspaceId: string, id: string, message: string) =>
    order(apiClient.post(url(workspaceId, `store/orders/${id}/claim/messages`), { message })),
};
