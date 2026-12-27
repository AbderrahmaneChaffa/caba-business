import { useCallback } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { queryKeys, teamApi } from '../../services/api';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import { useErrorMessage } from '../../shared/hooks/useErrorMessage';

export function useMembers(enabled = true) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.workspaces.members(workspaceId),
    queryFn: () => teamApi.members(workspaceId),
    enabled,
  });
}

export function useInvitations() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.workspaces.invitations(workspaceId),
    queryFn: () => teamApi.invitations(workspaceId),
  });
}

export function useRoles() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.workspaces.roles(workspaceId),
    queryFn: () => teamApi.roles(workspaceId),
  });
}

export function usePermissionList() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.workspaces.permissions(workspaceId),
    queryFn: () => teamApi.permissions(workspaceId),
    staleTime: Infinity,
  });
}

export function useActivity(page: number, userId: string | undefined) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'activity', page, userId),
    queryFn: () => teamApi.activity(workspaceId, { page, user_id: userId }),
    placeholderData: keepPreviousData,
    // Le journal bouge à chaque action de l'équipe
    staleTime: 0,
  });
}

/** Actions sur l'équipe. Tout est relu ensuite : places, rôles et droits dépendent les uns des autres. */
export function useTeamActions() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();

  /** Pour un formulaire : l'erreur lui revient. */
  const save = useCallback(
    async (action: (workspaceId: string) => Promise<unknown>) => {
      await action(workspaceId);
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all() });
    },
    [workspaceId, queryClient]
  );
  /** Pour un bouton : le résultat est annoncé. */
  const run = useCallback(
    async (action: (workspaceId: string) => Promise<unknown>, done: string) => {
      try {
        await save(action);
        toast.success(done);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    [save, errorMessage]
  );
  return { save, run };
}
