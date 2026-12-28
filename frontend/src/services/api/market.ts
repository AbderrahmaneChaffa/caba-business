import type {
  MarketHome,
  MarketInfo,
  Offer,
  OfferCard,
  Paginated,
  Shop,
  ShopCard,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

const read = async <T>(path: string) =>
  (await apiClient.get<{ data: T }>(`/market${path}`)).data.data;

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
};
