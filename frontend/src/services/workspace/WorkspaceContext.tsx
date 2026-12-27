import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys, workspaceApi } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { WorkspaceSummary } from '../../shared/types';

interface WorkspaceContextType {
  workspaces: WorkspaceSummary[];
  currentWorkspace: WorkspaceSummary | null;
  isLoading: boolean;
  isError: boolean;
  switchWorkspace: (id: string) => void;
  createWorkspace: (name: string) => Promise<void>;
  retry: () => Promise<unknown>;
}

const WorkspaceContext = createContext<WorkspaceContextType | null>(null);
const NONE: WorkspaceSummary[] = [];

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { isVerified } = useAuth();
  const selectedId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const switchWorkspace = useWorkspaceStore((state) => state.setCurrentWorkspaceId);

  // L'API refuse cette liste à un compte non vérifié
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: queryKeys.workspaces.all(),
    queryFn: workspaceApi.list,
    enabled: isVerified,
  });
  const workspaces = isVerified ? (data ?? NONE) : NONE;

  // Le choix mémorisé peut désigner un espace quitté depuis : il n'est retenu que s'il est dans la liste
  const currentWorkspace =
    workspaces.find(({ id }) => id === selectedId) ??
    (workspaces.length === 1 ? (workspaces[0] ?? null) : null);

  const createWorkspace = useCallback(
    async (name: string) => {
      const { id } = await workspaceApi.create(name);
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all() });
      switchWorkspace(id);
    },
    [queryClient, switchWorkspace]
  );

  const value = useMemo<WorkspaceContextType>(
    () => ({
      workspaces,
      currentWorkspace,
      isLoading: isVerified && isPending,
      isError: isError && workspaces.length === 0,
      switchWorkspace,
      createWorkspace,
      retry: refetch,
    }),
    [
      workspaces,
      currentWorkspace,
      isVerified,
      isPending,
      isError,
      switchWorkspace,
      createWorkspace,
      refetch,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used within a WorkspaceProvider');
  return context;
}
