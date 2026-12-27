import { useCallback } from 'react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';

/** Masque les actions impossibles. Ce n'est pas une protection : l'API vérifie chaque requête. */
export function usePermissions() {
  const { currentWorkspace } = useWorkspace();
  const permissions = currentWorkspace?.permissions;
  /** Vrai si le membre a au moins une des permissions. */
  return useCallback(
    (...names: string[]) => names.some((name) => permissions?.includes(name)),
    [permissions]
  );
}
