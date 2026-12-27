import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Dernier espace de travail choisi. Simple préférence d'affichage : l'API vérifie
 * l'appartenance à chaque requête.
 */
interface WorkspaceState {
  currentWorkspaceId: string | null;
  setCurrentWorkspaceId: (id: string | null) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      currentWorkspaceId: null,
      setCurrentWorkspaceId: (currentWorkspaceId) => set({ currentWorkspaceId }),
    }),
    {
      name: 'caba-workspace',
      version: 1,
      partialize: ({ currentWorkspaceId }) => ({ currentWorkspaceId }),
      migrate: () => ({ currentWorkspaceId: null }),
    }
  )
);
