import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import toast from 'react-hot-toast';
import { catalogApi, queryKeys, toApiFailure, type ListParams } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useI18n } from '../i18n/I18nProvider';
import { useErrorMessage } from './useErrorMessage';

type Resource =
  | 'currencies'
  | 'units'
  | 'categories'
  | 'expenseCategories'
  | 'exchangeRates'
  | 'suppliers'
  | 'products';
type Item<R extends Resource> = Awaited<ReturnType<(typeof catalogApi)[R]['get']>>;

/** Identifiant de l'espace courant ; RequireWorkspace garantit qu'il existe. */
export function useWorkspaceId() {
  return useWorkspace().currentWorkspace?.id ?? '';
}

/** Liste complète d'un petit référentiel (devises, unités, catégories). */
export function useAll<R extends Resource>(name: R, enabled = true) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, name, 'all'),
    queryFn: () => catalogApi[name].all(workspaceId) as Promise<Item<R>[]>,
    enabled: enabled && workspaceId !== '',
  });
}

export function usePage<R extends Resource>(name: R, params: ListParams) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, name, 'page', params),
    queryFn: async () => {
      const page = await catalogApi[name].page(workspaceId, params);
      return { items: page.data as Item<R>[], meta: page.meta };
    },
    // Garde la page affichée pendant le chargement de la suivante, sauf d'un autre espace
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId ? keepPreviousData(previous) : undefined,
  });
}

export function useItem<R extends Resource>(name: R, id: string | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, name, 'item', id),
    queryFn: () => catalogApi[name].get(workspaceId, id ?? '') as Promise<Item<R>>,
    enabled: id !== undefined,
  });
}

/** Après une écriture, tout ce qui est affiché pour cet espace est rechargé. */
export function useMutations<R extends Resource>(name: R) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const { t } = useI18n();
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId) }),
    [queryClient, workspaceId]
  );

  return {
    save: async (id: string | undefined, payload: Record<string, unknown>) => {
      const item = (await catalogApi[name].save(workspaceId, id, payload)) as Item<R>;
      await refresh();
      return item;
    },
    /** Renvoie faux, avec l'explication affichée, si l'API refuse. */
    remove: async (id: string) => {
      try {
        await catalogApi[name].remove(workspaceId, id);
      } catch (error) {
        toast.error(errorMessage(error), { duration: 8000 });
        // Déjà supprimé ailleurs : la liste affichée est périmée
        if (toApiFailure(error).status === 404) await refresh();
        return false;
      }
      await refresh();
      toast.success(t('common.deleted'));
      return true;
    },
  };
}
