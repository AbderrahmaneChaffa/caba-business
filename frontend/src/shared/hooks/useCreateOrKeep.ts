import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import { OfflineError, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { useOffline } from '../../services/offline/OfflineContext';
import { RESOURCES } from '../../services/offline/send';
import type { DraftKind, OfflineDraft } from '../../services/offline/store';
import { useI18n } from '../i18n/I18nProvider';
import type { Expense, Purchase } from '../types';
import { uuid } from '../utils/uuid';
import { useMutations, useWorkspaceId } from './useCatalog';

/** Saisie gardée sur l'appareil, rouverte depuis la page « Hors connexion ». */
export function useKeptDraft(kind: DraftKind): {
  /** « gone » : envoyée ou supprimée entre-temps. */
  status: 'none' | 'loading' | 'open' | 'gone';
  draft?: OfflineDraft;
} {
  const workspaceId = useWorkspaceId();
  const id = (useLocation().state as { offline?: string } | null)?.offline;
  const { drafts, isReady } = useOffline();
  // Une fois ouverte, elle reste dans le formulaire même si la liste change
  const [opened, setOpened] = useState<OfflineDraft>();
  const found = drafts.find(
    (draft) =>
      draft.id === id &&
      draft.kind === kind &&
      draft.workspaceId === workspaceId &&
      (draft.state === 'waiting' || draft.state === 'refused')
  );
  useEffect(() => {
    if (found) setOpened((current) => (current?.id === found.id ? current : found));
  }, [found]);

  if (!id) return { status: 'none' };
  if (opened?.id === id) return { status: 'open', draft: opened };
  return { status: isReady && !found ? 'gone' : 'loading' };
}

type Entry = Pick<
  OfflineDraft,
  'title' | 'date' | 'amount' | 'currency' | 'payload' | 'values' | 'products' | 'files'
>;
type Saved = { purchase: Purchase; expense: Expense };

/**
 * Enregistre un achat ou une dépense ; si le serveur ne répond pas, garde la saisie sur l'appareil et ouvre
 * la page « Hors connexion ». Renvoie alors null. Dans les deux cas l'identifiant d'envoi est le même : le
 * serveur ne peut pas l'enregistrer deux fois.
 */
export function useCreateOrKeep<K extends DraftKind>(kind: K, reopened?: OfflineDraft) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user } = useAuth();
  const workspaceId = useWorkspaceId();
  const { keep, drop, hold } = useOffline();
  const { save } = useMutations(RESOURCES[kind]);
  const [id] = useState(() => reopened?.id ?? uuid());

  const reopenedId = reopened?.id;
  useEffect(() => (reopenedId ? hold(reopenedId) : undefined), [reopenedId, hold]);

  return async (entry: Entry): Promise<Saved[K] | null> => {
    const draft: OfflineDraft = {
      ...entry,
      id,
      userId: user?.id ?? '',
      workspaceId,
      kind,
      createdAt: reopened?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      state: 'waiting',
    };
    if (navigator.onLine) {
      try {
        const saved = await save(undefined, entry.payload, id);
        // Les photos d'une saisie rouverte partent ensuite d'elles-mêmes
        if (reopened?.files.length)
          await keep({
            ...draft,
            ...{ payload: {}, values: {}, products: [], files: reopened.files },
            state: 'sent',
            record: { id: saved.id, code: saved.code },
          });
        else if (reopened) await drop(id);
        return saved as Saved[K];
      } catch (error) {
        const { code, record } = toApiFailure(error);
        if (code === 'ALREADY_RECORDED' && record)
          Object.assign(draft, { state: 'conflict', problem: { code }, record });
        else if (code !== 'NETWORK') throw error;
      }
    }
    try {
      await keep(draft);
    } catch {
      throw new OfflineError('STORAGE_REFUSED');
    }
    if (draft.state === 'waiting') toast.success(t('offline.kept'), { duration: 6000 });
    void navigate('/offline', { replace: true });
    return null;
  };
}
