import type {
  Cart,
  Fulfilment,
  MarketHome,
  MarketInfo,
  Offer,
  OfferCard,
  Paginated,
  PlacedOrder,
  Shop,
  ShopCard,
  TrackedOrder,
  WantedLine,
} from '../../shared/types';
import { apiClient, sentOnce } from './apiClient';
import type { ListParams } from './catalog';

export interface CartRequest {
  lines: WantedLine[];
  wilaya: string | null;
  /** Adresse de la boutique et mode de remise choisi. */
  fulfilments: Record<string, Fulfilment>;
}

const read = async <T>(path: string) =>
  (await apiClient.get<{ data: T }>(`/market${path}`)).data.data;

/** La clé d'une commande voyage dans un en-tête : elle n'entre dans aucun journal d'adresses. */
const order = (number: string, key: string) =>
  [`/market/orders/${encodeURIComponent(number)}`, { headers: { 'X-Order-Key': key } }] as const;

/** Pages publiques de Caba Market : sans compte ni espace. */
export const marketApi = {
  /** Lu même quand la place de marché est fermée. */
  info: () => read<MarketInfo>(''),
  home: () => read<MarketHome>('/home'),
  offers: async (params: ListParams) =>
    (
      await apiClient.get<
        Paginated<OfferCard> & {
          meta: { /** Rien d'exact : voici ce qui s'en rapproche. */ is_approximate: boolean };
        }
      >('/market/listings', { params })
    ).data,
  offer: (slug: string) => read<Offer>(`/listings/${encodeURIComponent(slug)}`),
  shops: async (params: ListParams) =>
    (await apiClient.get<Paginated<ShopCard>>('/market/stores', { params })).data,
  shop: (slug: string) => read<Shop>(`/stores/${encodeURIComponent(slug)}`),

  /** Relit le panier : rien n'est réservé. */
  cart: async (cart: CartRequest) =>
    (await apiClient.post<{ data: Cart }>('/market/cart', cart)).data.data,
  /** Une commande par boutique. */
  placeOrder: async (payload: Record<string, unknown>, sendKey: string) =>
    (await apiClient.post<{ data: PlacedOrder[] }>('/market/orders', payload, sentOnce(sendKey)))
      .data.data,
  /** Pour qui n'a plus le lien de sa commande. */
  findOrder: async (number: string, phone: string) =>
    (
      await apiClient.post<{ data: Pick<PlacedOrder, 'number' | 'key'> }>('/market/orders/find', {
        number,
        phone,
      })
    ).data.data,
  order: async (number: string, key: string) =>
    (await apiClient.get<{ data: TrackedOrder }>(...order(number, key))).data.data,
  cancelOrder: async (number: string, key: string) => {
    const [url, config] = order(number, key);
    return (await apiClient.post<{ data: TrackedOrder }>(`${url}/cancel`, {}, config)).data.data;
  },
};
