import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Workspace, WorkspaceMember } from '../shared/types/workspace';

interface WorkspaceState {
  currentWorkspaceId: string | null;
  currentWorkspace: Workspace | null;
  currentMembership: WorkspaceMember | null;
  workspaces: Workspace[];
  isLoading: boolean;

  // Actions
  setCurrentWorkspace: (workspace: Workspace | null, membership?: WorkspaceMember | null) => void;
  setCurrentWorkspaceId: (id: string | null) => void;
  setWorkspaces: (workspaces: Workspace[]) => void;
  addWorkspace: (workspace: Workspace) => void;
  updateWorkspace: (id: string, updates: Partial<Workspace>) => void;
  removeWorkspace: (id: string) => void;
  setLoading: (loading: boolean) => void;
  clearCurrentWorkspace: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      currentWorkspaceId: null,
      currentWorkspace: null,
      currentMembership: null,
      workspaces: [],
      isLoading: false,

      setCurrentWorkspace: (workspace, membership = null) =>
        set({
          currentWorkspace: workspace,
          currentWorkspaceId: workspace?.id ?? null,
          currentMembership: membership,
        }),

      setCurrentWorkspaceId: (id) => {
        const workspace = id ? get().workspaces.find(w => w.id === id) : null;
        set({
          currentWorkspaceId: id,
          currentWorkspace: workspace,
        });
      },

      setWorkspaces: (workspaces) => set({ workspaces }),

      addWorkspace: (workspace) =>
        set((state) => ({
          workspaces: [...state.workspaces, workspace],
        })),

      updateWorkspace: (id, updates) =>
        set((state) => ({
          workspaces: state.workspaces.map((w) =>
            w.id === id ? { ...w, ...updates } : w
          ),
          currentWorkspace:
            state.currentWorkspace?.id === id
              ? { ...state.currentWorkspace, ...updates }
              : state.currentWorkspace,
        })),

      removeWorkspace: (id) =>
        set((state) => ({
          workspaces: state.workspaces.filter((w) => w.id !== id),
          currentWorkspaceId:
            state.currentWorkspaceId === id ? null : state.currentWorkspaceId,
          currentWorkspace:
            state.currentWorkspace?.id === id ? null : state.currentWorkspace,
        })),

      setLoading: (isLoading) => set({ isLoading }),

      clearCurrentWorkspace: () =>
        set({
          currentWorkspaceId: null,
          currentWorkspace: null,
          currentMembership: null,
        }),
    }),
    {
      name: 'caba-workspace',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        currentWorkspaceId: state.currentWorkspaceId,
        workspaces: state.workspaces,
      }),
    }
  )
);