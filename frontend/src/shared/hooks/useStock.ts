import { useCallback } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { inventoryApi, queryKeys, type ListParams } from '../../services/api';
import { useWorkspaceId } from './useCatalog';
import { useErrorMessage } from './useErrorMessage';
import { useSendKey } from './useSendKey';

/** Toutes les lectures du stock partagent la clé « stock » : une écriture les périme ensemble. */
function useStockQuery<T>(
  parts: unknown[],
  load: (workspaceId: string) => Promise<T>,
  enabled = true
) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'stock', ...parts),
    queryFn: () => load(workspaceId),
    enabled: enabled && workspaceId !== '',
    // Garde la page affichée pendant le chargement de la suivante, sauf d'un autre espace ou onglet
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId && query.queryKey[3] === parts[0]
        ? keepPreviousData(previous)
        : undefined,
  });
}

export const useStockLevels = (params: ListParams) =>
  useStockQuery(['levels', params], (id) => inventoryApi.levels(id, params));

export const useBatches = (params: ListParams) =>
  useStockQuery(['batches', params], (id) => inventoryApi.batches(id, params));

export const useMovements = (params: ListParams) =>
  useStockQuery(['movements', params], (id) => inventoryApi.movements(id, params));

export const useTransfers = (params: ListParams) =>
  useStockQuery(['transfers', params], (id) => inventoryApi.transfers(id, params));

export const useValuation = () => useStockQuery(['valuation'], (id) => inventoryApi.valuation(id));

export const useWarehouses = (enabled = true) =>
  useStockQuery(['warehouses'], (id) => inventoryApi.warehouses(id), enabled);

/** Jamais la fiche d'un autre produit en attendant : on y saisit des quantités. */
export function useProductStock(productId: string | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'stock', 'product', productId),
    queryFn: () => inventoryApi.product(workspaceId, productId ?? ''),
    enabled: productId !== undefined && workspaceId !== '',
  });
}

export function useReceptions(purchaseId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'purchases', 'receptions', purchaseId),
    queryFn: () => inventoryApi.receptions(workspaceId, purchaseId),
  });
}

/** Écritures du stock, puis rechargement de ce qu'elles ont pu changer. */
export function useStockActions() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const once = useSendKey();

  /** Lancée par un formulaire, qui affiche lui-même l'erreur. */
  const run = useCallback(
    async (action: (workspaceId: string, key: string) => Promise<unknown>) => {
      await once((key) => action(workspaceId, key));
      await Promise.all(
        [
          'stock',
          'purchases',
          'sales',
          'products',
          'trips',
          'expenses',
          'dashboard',
          'profitability',
          'listings',
        ].map((resource) =>
          queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId, resource) })
        )
      );
    },
    [queryClient, workspaceId, once]
  );

  /** Lancée par un bouton. Renvoie faux, avec l'explication affichée, si l'API refuse. */
  const act = useCallback(
    async (action: (workspaceId: string) => Promise<unknown>) => {
      try {
        await run(action);
        return true;
      } catch (error) {
        toast.error(errorMessage(error), { duration: 8000 });
        return false;
      }
    },
    [run, errorMessage]
  );

  return { run, act };
}
