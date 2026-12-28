import { useCallback } from 'react';
import { useWorkspace } from '../../services/workspace/WorkspaceContext';
import type { MessageId } from '../i18n/messages/fr';

type NameOf<Id> = Id extends `permission.${infer Name}` ? Name : never;
/** Droits qui ont un libellé : un nom mal écrit ne compile pas, au lieu de tout cacher en silence. */
export type Permission = NameOf<MessageId>;

/** Masque les actions impossibles. Ce n'est pas une protection : l'API vérifie chaque requête. */
export function usePermissions() {
  const { currentWorkspace } = useWorkspace();
  const permissions = currentWorkspace?.permissions;
  /** Vrai si le membre a au moins une des permissions. */
  return useCallback(
    (...names: Permission[]) => names.some((name) => permissions?.includes(name)),
    [permissions]
  );
}
