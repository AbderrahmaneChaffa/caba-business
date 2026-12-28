import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, adminMarketApi, queryKeys, type ListParams } from '../../services/api';
import type {
  AdminCase,
  AdminListing,
  AdminOrder,
  AdminPayment,
  AdminStore,
  AdminSubscription,
  AdminUser,
  AdminWorkspace,
  Paginated,
  PlatformLog,
} from '../../shared/types';

interface Lists {
  users: AdminUser;
  workspaces: AdminWorkspace;
  subscriptions: AdminSubscription;
  payments: AdminPayment;
  logs: PlatformLog;
}

type Read<T> = (params: ListParams) => Promise<Paginated<T>>;

/** Une page de liste. L'administration montre l'état du moment : elle relit à chaque ouverture. */
const useList = <T>(key: string[], read: Read<T>, params: ListParams) =>
  useQuery<Paginated<T>>({
    queryKey: queryKeys.admin(...key, params),
    queryFn: () => read(params),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

export const useAdminPage = <K extends keyof Lists>(list: K, params: ListParams) =>
  useList([list], adminApi[list] as unknown as Read<Lists[K]>, params);

interface MarketLists {
  stores: AdminStore;
  listings: AdminListing;
  orders: AdminOrder;
  cases: AdminCase;
}
export const useMarketPage = <K extends keyof MarketLists>(list: K, params: ListParams) =>
  useList(['market', list], adminMarketApi[list] as unknown as Read<MarketLists[K]>, params);

/** Fiche ou réglages de Caba Market, relus à chaque ouverture. */
export const useMarketItem = <T>(key: string[], read: () => Promise<T>) =>
  useQuery({ queryKey: queryKeys.admin('market', ...key), queryFn: read, staleTime: 0 });

/** Écriture qui rend la fiche à jour. Listes, compteurs et pages publiques se reliront à leur ouverture. */
export function useMarketWrite() {
  const queryClient = useQueryClient();
  return async <T>(key: string[], write: Promise<T>) => {
    const queryKey = queryKeys.admin('market', ...key);
    try {
      queryClient.setQueryData(queryKey, await write);
    } catch (error) {
      // Refusée parce que l'état a changé : la fiche affichée est périmée
      void queryClient.invalidateQueries({ queryKey });
      throw error;
    }
    await Promise.all(
      [queryKeys.admin('market'), queryKeys.market()].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey, refetchType: 'none' })
      )
    );
  };
}

export const useAdminSettings = () =>
  useQuery({ queryKey: queryKeys.admin('settings'), queryFn: adminApi.settings, staleTime: 0 });

export const useAdminPlans = () =>
  useQuery({ queryKey: queryKeys.admin('plans'), queryFn: adminApi.plans });
