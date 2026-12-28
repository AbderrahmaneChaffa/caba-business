import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys, toApiFailure } from '../api';
import { useAuth } from '../auth/AuthContext';
import { usePWA } from '../pwa/PWAContext';
import { isToSend, sendDraft } from './send';
import { draftStore, type OfflineDraft } from './store';

/** Une saisie envoyée reste visible une semaine, sans son détail. */
const SENT_FOR = 7 * 24 * 60 * 60_000;
const RETRY_EVERY = 60_000;

export interface SyncReport {
  sent: number;
  /** Refusées ou déjà enregistrées avec un autre contenu : la personne doit décider. */
  blocked: number;
}

interface OfflineContextType {
  /** Saisies de ce compte gardées sur cet appareil, tous espaces confondus, de la plus ancienne à la plus récente. */
  drafts: OfflineDraft[];
  /** Faux tant que l'appareil n'a pas été lu. */
  isReady: boolean;
  /** Pas encore enregistrées sur le serveur. */
  pending: OfflineDraft[];
  isSyncing: boolean;
  /** Dernier envoi qui a changé quelque chose. */
  report: SyncReport | null;
  keep: (draft: OfflineDraft) => Promise<void>;
  drop: (id: string) => Promise<void>;
  /** Une saisie rouverte dans le formulaire ne part pas d'elle-même. Renvoie de quoi la libérer. */
  hold: (id: string) => () => void;
  sync: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextType | null>(null);

/** Un seul onglet envoie à la fois. Le serveur, lui, refuse de toute façon les doublons. */
const alone = async (action: () => Promise<void>) => {
  if (!('locks' in navigator)) return action();
  await navigator.locks.request('caba-offline', { ifAvailable: true }, (lock) =>
    lock ? action() : undefined
  );
};

export function OfflineProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user, isVerified } = useAuth();
  const { isOnline } = usePWA();
  const userId = isVerified ? user?.id : undefined;
  const [drafts, setDrafts] = useState<OfflineDraft[]>([]);
  const [isReady, setReady] = useState(false);
  const [isSyncing, setSyncing] = useState(false);
  const [report, setReport] = useState<SyncReport | null>(null);
  const running = useRef(false);
  const held = useRef(new Set<string>());

  const reload = useCallback(async () => {
    if (!userId) return setDrafts([]);
    try {
      setDrafts(await draftStore.ofUser(userId));
    } catch {
      setDrafts([]); // stockage refusé par le navigateur : rien n'a pu y être gardé
    }
  }, [userId]);

  const keep = useCallback(
    async (draft: OfflineDraft) => {
      await draftStore.put(draft);
      await reload();
    },
    [reload]
  );
  const drop = useCallback(
    async (id: string) => {
      await draftStore.remove(id);
      await reload();
    },
    [reload]
  );

  const sync = useCallback(async () => {
    if (!userId || running.current || !navigator.onLine) return;
    running.current = true;
    setSyncing(true);
    const result: SyncReport = { sent: 0, blocked: 0 };
    const touched = new Set<string>();
    try {
      await alone(async () => {
        for (const { id } of await draftStore.ofUser(userId)) {
          // Relue juste avant l'envoi : elle a pu être corrigée ou supprimée entre-temps
          const draft = await draftStore.get(id);
          if (!draft || !isToSend(draft) || held.current.has(id)) continue;
          touched.add(draft.workspaceId);
          try {
            await sendDraft(draft, async (next) => {
              await draftStore.put(next);
              if (draft.state === 'sent' || next.files.length < draft.files.length) return;
              if (next.state === 'sent') result.sent += 1;
              else result.blocked += 1;
            });
          } catch (error) {
            // Une panne du serveur sur cette saisie ne retient pas les suivantes
            if (toApiFailure(error).status < 500) throw error;
          }
        }
      });
    } catch {
      // Connexion perdue ou serveur indisponible : la suite partira au prochain essai
    }
    for (const workspaceId of touched)
      void queryClient.invalidateQueries({ queryKey: queryKeys.business(workspaceId) });
    await reload();
    if (result.sent + result.blocked > 0) setReport(result);
    setSyncing(false);
    running.current = false;
  }, [userId, queryClient, reload]);

  const hold = useCallback(
    (id: string) => {
      held.current.add(id);
      return () => {
        held.current.delete(id);
        void sync();
      };
    },
    [sync]
  );

  useEffect(() => {
    let current = true;
    setReport(null);
    setReady(false);
    void (async () => {
      try {
        for (const { id, state, updatedAt } of userId ? await draftStore.ofUser(userId) : [])
          if (state === 'sent' && Date.now() - updatedAt > SENT_FOR) await draftStore.remove(id);
      } catch {
        // Stockage refusé par le navigateur : la lecture qui suit le constatera aussi
      }
      await reload();
      if (current) setReady(true);
    })();
    return () => {
      current = false;
    };
  }, [userId, reload]);

  const waiting = drafts.some(isToSend);
  useEffect(() => {
    if (!waiting || !isOnline) return;
    void sync();
    const timer = window.setInterval(() => void sync(), RETRY_EVERY);
    return () => window.clearInterval(timer);
  }, [waiting, isOnline, sync]);

  // Ce qui a été lu hors connexion a pu changer depuis
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!isOnline) wasOffline.current = true;
    else if (wasOffline.current) {
      wasOffline.current = false;
      void queryClient.invalidateQueries();
    }
  }, [isOnline, queryClient]);

  const value = useMemo<OfflineContextType>(
    () => ({
      drafts,
      isReady,
      pending: drafts.filter(({ state }) => state !== 'sent'),
      isSyncing,
      report,
      keep,
      drop,
      hold,
      sync,
    }),
    [drafts, isReady, isSyncing, report, keep, drop, hold, sync]
  );
  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline() {
  const context = useContext(OfflineContext);
  if (!context) throw new Error('useOffline must be used within an OfflineProvider');
  return context;
}
