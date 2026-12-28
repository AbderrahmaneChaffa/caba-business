import { useCallback, useEffect } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys, subscriptionApi } from '../../services/api';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import { useWorkspaceId } from './useCatalog';

/** Abonnement de l'espace, relu à chaque ouverture : l'administration a pu valider un paiement. */
export function useSubscription() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const access = useWorkspace().currentWorkspace?.access;
  const query = useQuery({
    queryKey: queryKeys.business(workspaceId, 'subscription'),
    queryFn: () => subscriptionApi.show(workspaceId),
    enabled: workspaceId !== '',
    staleTime: 0,
  });

  // L'accès a changé depuis l'ouverture de l'application : les actions proposées doivent suivre
  const current = query.data?.access;
  useEffect(() => {
    if (current && access && current !== access)
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all(), exact: true });
  }, [current, access, queryClient]);

  return query;
}

export const useSubscriptionPayments = (page: number) => {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'subscription', 'payments', page),
    queryFn: () => subscriptionApi.payments(workspaceId, { page, per_page: 10 }),
    enabled: workspaceId !== '',
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
};

/** Après un changement : l'abonnement, ses paiements et les droits de l'espace. */
export function useRefreshSubscription() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.business(workspaceId, 'subscription'),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all(), exact: true }),
      ]),
    [queryClient, workspaceId]
  );
}
