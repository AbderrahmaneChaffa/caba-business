import { useQuery } from '@tanstack/react-query';
import { platformApi, queryKeys } from '../../services/api';

/** Demandes du support pour lire les données de cet espace. */
export const useSupportAccesses = (workspaceId: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.business(workspaceId, 'support-accesses'),
    queryFn: () => platformApi.supportAccesses(workspaceId),
    enabled: enabled && workspaceId !== '',
    staleTime: 60_000,
  });
