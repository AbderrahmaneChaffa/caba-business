import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Product } from '../../shared/types';

export type DraftKind = 'purchase' | 'expense';

/**
 * - waiting : partira à la prochaine connexion ;
 * - refused : le serveur l'a refusée, il faut la corriger ;
 * - conflict : le serveur a déjà enregistré cette saisie, avec un autre contenu ;
 * - sent : enregistrée ; seul un résumé reste quelques jours.
 */
export type DraftState = 'waiting' | 'refused' | 'conflict' | 'sent';

export interface OfflineDraft {
  /** Sert aussi de clé d'envoi : le serveur n'enregistre jamais deux fois la même. */
  id: string;
  userId: string;
  workspaceId: string;
  kind: DraftKind;
  /** Fournisseur d'un achat, catégorie d'une dépense. */
  title: string;
  date: string;
  amount: string | null;
  currency: string;
  /** Corps de la requête, tel qu'il partira. */
  payload: Record<string, unknown>;
  /** Champs du formulaire et fiches des produits choisis, pour le rouvrir. */
  values: Record<string, unknown>;
  products: Product[];
  /** Photos à joindre une fois la saisie enregistrée. */
  files: File[];
  createdAt: number;
  updatedAt: number;
  state: DraftState;
  /** Refus de la saisie, ou d'une de ses photos : code de l'API et, s'il existe, message du champ en cause. */
  problem?: { code: string; message?: string } | undefined;
  /** Opération enregistrée sur le serveur. */
  record?: { id: string; code: string } | undefined;
}

interface KeptAnswer {
  data: unknown;
  savedAt: number;
}

interface Schema extends DBSchema {
  drafts: { key: string; value: OfflineDraft };
  /** Listes nécessaires à la saisie : devises, fournisseurs, produits… */
  answers: { key: string; value: KeptAnswer };
}

let opening: Promise<IDBPDatabase<Schema>> | undefined;

function database() {
  opening ??= openDB<Schema>('caba-business', 1, {
    upgrade(db) {
      db.createObjectStore('drafts', { keyPath: 'id' });
      db.createObjectStore('answers');
    },
    // Une version plus récente, ouverte dans un autre onglet, ne doit pas attendre celle-ci
    blocking: (_current, _blocked, event) => {
      (event.target as IDBDatabase).close();
      opening = undefined;
    },
    terminated: () => (opening = undefined),
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

export const draftStore = {
  ofUser: async (userId: string) =>
    (await (await database()).getAll('drafts'))
      .filter((draft) => draft.userId === userId)
      .sort((a, b) => a.createdAt - b.createdAt),
  get: async (id: string) => (await database()).get('drafts', id),
  put: async (draft: OfflineDraft) => {
    await (await database()).put('drafts', draft);
  },
  remove: async (id: string) => (await database()).delete('drafts', id),
};

/**
 * Réponses gardées pour la saisie hors connexion. Un confort : si le navigateur refuse le stockage
 * (navigation privée, disque plein), l'application continue sans elles.
 */
export const answerStore = {
  get: async (key: string) => {
    try {
      return await (await database()).get('answers', key);
    } catch {
      return undefined;
    }
  },
  put: async (key: string, data: unknown) => {
    try {
      await (await database()).put('answers', { data, savedAt: Date.now() }, key);
    } catch {
      // Rien à faire : la liste sera redemandée au serveur
    }
  },
  clear: async () => {
    try {
      await (await database()).clear('answers');
    } catch {
      // Rien n'a pu être gardé
    }
  },
};
