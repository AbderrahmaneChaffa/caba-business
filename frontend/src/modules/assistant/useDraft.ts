import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { documentApi, queryKeys } from '../../services/api';
import { useWorkspaceId } from '../../shared/hooks/useCatalog';
import type { DraftKind, DraftNotice, Drafts, PreparedDraft } from '../../shared/types';

/** D'où vient le brouillon : la phrase, ou les fichiers et les images qui en ont été tirées. */
export interface DraftSource {
  text?: string;
  files?: File[];
  pages?: Blob[];
}
export interface Prepared<K extends DraftKind> extends DraftSource {
  id: string;
  kind: K;
  draft: Drafts[K];
  notices: DraftNotice[];
}

export const FORMS: Record<DraftKind, string> = {
  purchase: '/purchases/new',
  expense: '/expenses/new',
  sale: '/sales/new',
};

/**
 * Le brouillon reste en mémoire, dans le cache de l'espace courant : il disparaît avec lui à la
 * déconnexion et ne peut pas s'ouvrir dans un autre espace. L'adresse n'en porte que l'identifiant.
 */
const keyOf = (workspaceId: string, id: string) => queryKeys.business(workspaceId, 'draft', id);

export function useOpenDraft() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return ({ kind, draft, notices }: PreparedDraft, source: DraftSource) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    queryClient.setQueryData(keyOf(workspaceId, id), { id, kind, draft, notices, ...source });
    void navigate(FORMS[kind], { state: { draft: id } });
  };
}

/** Brouillon à reprendre dans ce formulaire, s'il a été ouvert par l'assistant. */
export function useDraft<K extends DraftKind>(kind: K): Prepared<K> | undefined {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const state = useLocation().state as { draft?: string } | null;
  const [prepared] = useState(() =>
    state?.draft
      ? queryClient.getQueryData<Prepared<DraftKind>>(keyOf(workspaceId, state.draft))
      : undefined
  );
  return prepared?.kind === kind ? (prepared as Prepared<K>) : undefined;
}

/**
 * Après l'enregistrement : le brouillon ne peut plus resservir, et la photo rejoint la fiche.
 * Renvoie faux si un fichier n'a pas pu être joint.
 */
export function useFinishDraft() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return async (
    prepared: Prepared<'purchase' | 'expense'> | Prepared<'sale'>,
    recordId: string
  ) => {
    queryClient.removeQueries({ queryKey: keyOf(workspaceId, prepared.id) });
    if (prepared.kind === 'sale' || !prepared.files) return true;
    const [owner, type] =
      prepared.kind === 'purchase'
        ? (['purchases', 'invoice'] as const)
        : (['expenses', 'receipt'] as const);
    try {
      for (const file of prepared.files)
        await documentApi.upload(workspaceId, owner, recordId, file, type);
      return true;
    } catch {
      return false;
    }
  };
}
