import type {
  AdminCase,
  AdminCaseDetails,
  AdminCategory,
  AdminListing,
  AdminListingAction,
  AdminListingDetails,
  AdminMarketOverview,
  AdminOrder,
  AdminStore,
  AdminStoreAction,
  AdminStoreDetails,
  CaseStatus,
  Paginated,
} from '../../shared/types';
import { apiClient } from './apiClient';
import type { ListParams } from './catalog';

interface Data<T> {
  data: T;
}
const ROOT = '/admin/market';
const read = async <T>(path: string) => (await apiClient.get<Data<T>>(ROOT + path)).data.data;
const put = async <T>(path: string, payload: object) =>
  (await apiClient.put<Data<T>>(ROOT + path, payload)).data.data;
const post = async <T>(path: string, payload: object) =>
  (await apiClient.post<Data<T>>(ROOT + path, payload)).data.data;
const list =
  <T>(path: string) =>
  async (params: ListParams) =>
    (await apiClient.get<Paginated<T>>(ROOT + path, { params })).data;

export type CategoryPayload = Pick<AdminCategory, 'name' | 'icon' | 'is_active'>;

/** Administration de Caba Market : mêmes contrôles que le reste de l'administration. */
export const adminMarketApi = {
  overview: () => read<AdminMarketOverview>(''),

  stores: list<AdminStore>('/stores'),
  store: (id: string) => read<AdminStoreDetails>(`/stores/${id}`),
  decideStore: (id: string, action: AdminStoreAction, reason?: string) =>
    put<AdminStoreDetails>(`/stores/${id}/status`, { action, reason }),

  listings: list<AdminListing>('/listings'),
  listing: (id: string) => read<AdminListingDetails>(`/listings/${id}`),
  decideListing: (id: string, action: AdminListingAction, reason?: string) =>
    put<AdminListingDetails>(`/listings/${id}/status`, { action, reason }),

  orders: list<AdminOrder>('/orders'),

  cases: list<AdminCase>('/cases'),
  case: (id: string) => read<AdminCaseDetails>(`/cases/${id}`),
  answerCase: (id: string, message: string) =>
    post<AdminCaseDetails>(`/cases/${id}/messages`, { message }),
  closeCase: (id: string, status: Exclude<CaseStatus, 'open'>, reason: string) =>
    put<AdminCaseDetails>(`/cases/${id}/status`, { status, reason }),

  categories: () => read<AdminCategory[]>('/categories'),
  saveCategory: (id: string | undefined, payload: CategoryPayload) =>
    id
      ? put<AdminCategory[]>(`/categories/${id}`, payload)
      : post<AdminCategory[]>('/categories', payload),
  orderCategories: (ids: string[]) => put<AdminCategory[]>('/categories/order', { ids }),
  removeCategory: async (id: string) =>
    (await apiClient.delete<Data<AdminCategory[]>>(`${ROOT}/categories/${id}`)).data.data,
};
