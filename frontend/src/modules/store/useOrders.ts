import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ordersApi, queryKeys, type ListParams } from '../../services/api';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';
import type { MarketOrder } from '../../shared/types';

/** Une commande acceptée est une vente : client, stock, factures et bénéfices en dépendent aussi. */
const DEPENDENTS = [
  'sales',
  'customers',
  'products',
  'stock',
  'listings',
  'invoices',
  'profitability',
  'dashboard',
] as const;

export function useOrders(params: ListParams) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'orders', 'page', params),
    queryFn: () => ordersApi.page(workspaceId, params),
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId ? keepPreviousData(previous) : undefined,
    // Des commandes arrivent pendant que la liste est ouverte
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}

export function useOrder(id: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'orders', 'item', id),
    queryFn: () => ordersApi.get(workspaceId, id),
    // L'acheteur peut annuler entre-temps, et le stock changer
    staleTime: 0,
  });
}

export function useOrderActions(id: string) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.business(workspaceId, 'orders', 'page'),
      }),
      ...DEPENDENTS.map((resource) =>
        queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId, resource) })
      ),
    ]);

  /** Écriture lancée par un formulaire, qui affiche lui-même l'erreur. */
  const write = async (action: (workspaceId: string) => Promise<MarketOrder>) => {
    const order = await action(workspaceId);
    queryClient.setQueryData(queryKeys.business(workspaceId, 'orders', 'item', id), order);
    await refresh();
  };
  /** Message d'une réclamation. Refusé si elle vient d'être close : la commande se relit. */
  const answerClaim = async (message: string) => {
    try {
      await write((workspaceId) => ordersApi.answerClaim(workspaceId, id, message));
    } catch (error) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.business(workspaceId, 'orders', 'item', id),
      });
      throw error;
    }
  };
  return {
    write,
    answerClaim,
    /** Renvoie faux, avec l'explication affichée, si l'API refuse. */
    act: async (action: (workspaceId: string) => Promise<MarketOrder>) => {
      try {
        await write(action);
        return true;
      } catch (error) {
        toast.error(errorMessage(error), { duration: 8000 });
        // Changée par l'acheteur ou un collègue : la fiche affichée est périmée
        await queryClient.invalidateQueries({
          queryKey: queryKeys.business(workspaceId, 'orders'),
        });
        return false;
      }
    },
  };
}
