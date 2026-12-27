import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { profitabilityApi, queryKeys, type ListParams } from '../../services/api';
import { useWorkspaceId } from './useCatalog';

/** Tout se calcule depuis les opérations : une écriture, où qu'elle soit, périme ces lectures ensemble. */
function useProfitQuery<T>(
  parts: [string, ...unknown[]],
  load: (workspaceId: string) => Promise<T>,
  {
    /** Nombre d'éléments de « parts » qui désignent la même chose : la réponse précédente reste affichée. */
    same = 1,
    enabled = true,
  } = {}
) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'profitability', ...parts),
    queryFn: () => load(workspaceId),
    enabled: enabled && workspaceId !== '',
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId &&
      parts.slice(0, same).every((part, index) => query.queryKey[index + 3] === part)
        ? keepPreviousData(previous)
        : undefined,
  });
}

export const useProfitOverview = (params: ListParams, enabled: boolean) =>
  useProfitQuery(['overview', params], (id) => profitabilityApi.overview(id, params), { enabled });

export const useProductProfits = (params: ListParams, enabled: boolean) =>
  useProfitQuery(['products', params], (id) => profitabilityApi.products(id, params), { enabled });

export const useTripProfits = (params: ListParams) =>
  useProfitQuery(['trips', params], (id) => profitabilityApi.trips(id, params));

export const useTripProfit = (tripId: string) =>
  useProfitQuery(['trip', tripId], (id) => profitabilityApi.trip(id, tripId), {
    same: 2,
  });

export const usePriceList = (params: ListParams) =>
  useProfitQuery(['prices', params], (id) => profitabilityApi.prices(id, params));

/** Jamais les prix d'un autre article en attendant : on les modifie. */
export const usePriceAdvice = (productId: string, variantId: string, params: ListParams = {}) =>
  useProfitQuery(
    ['advice', productId, variantId, params],
    (id) =>
      profitabilityApi.advice(id, productId, { variant_id: variantId || undefined, ...params }),
    { same: 3 }
  );

/** Décision d'un prix, ou des valeurs proposées par défaut. Le formulaire affiche lui-même l'erreur. */
export function usePriceActions() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return async <T>(action: (workspaceId: string) => Promise<T>) => {
    const result = await action(workspaceId);
    // Les ventes en cours de saisie proposent le prix décidé
    await Promise.all(
      ['profitability', 'sales'].map((resource) =>
        queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId, resource) })
      )
    );
    return result;
  };
}
