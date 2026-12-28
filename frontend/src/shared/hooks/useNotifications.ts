import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi, queryKeys, type ListParams } from '../../services/api';
import { useWorkspaceId } from './useCatalog';

const CHECK_EVERY = 2 * 60_000;

/** Nombre de notifications non lues, relu de temps en temps tant que l'application est à l'écran. */
export function useUnreadCount() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'notifications', 'count'),
    queryFn: () => notificationsApi.unread(workspaceId),
    enabled: workspaceId !== '',
    staleTime: CHECK_EVERY / 2,
    refetchInterval: CHECK_EVERY,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

export function useNotices(params: ListParams) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'notifications', 'page', params),
    queryFn: () => notificationsApi.page(workspaceId, params),
    staleTime: 0,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === workspaceId ? keepPreviousData(previous) : undefined,
  });
}

export function useNoticeChoices() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: queryKeys.business(workspaceId, 'notifications', 'choices'),
    queryFn: () => notificationsApi.choices(workspaceId),
  });
}

/** Marque une notification, ou toutes, comme lues. */
export function useReadNotice() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return async (id?: string) => {
    try {
      await notificationsApi.read(workspaceId, id);
    } catch {
      return; // Elle reste non lue, ce que la liste montre déjà
    }
    for (const part of ['count', 'page'])
      void queryClient.invalidateQueries({
        queryKey: queryKeys.business(workspaceId, 'notifications', part),
      });
  };
}
