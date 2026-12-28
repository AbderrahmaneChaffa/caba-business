import type { Expense, Purchase } from '../../shared/types';
import { catalogApi, documentApi } from '../api/catalog';
import { toApiFailure } from '../api/errors';
import type { OfflineDraft } from './store';

export const RESOURCES = { purchase: 'purchases', expense: 'expenses' } as const;

/** Vrai si la même demande peut réussir plus tard sans rien changer. */
export const isPassing = (error: unknown) => {
  const { status } = toApiFailure(error);
  return status === 0 || status === 401 || status === 429 || status >= 500;
};

const problemOf = (error: unknown): OfflineDraft['problem'] => {
  const { code, fields } = toApiFailure(error);
  const message = Object.values(fields)[0];
  return { code, ...(message && { message }) };
};

/** Photo d'un achat : une facture ; d'une dépense : un reçu. */
export const attachFile = (
  { kind, workspaceId }: Pick<OfflineDraft, 'kind' | 'workspaceId'>,
  recordId: string,
  file: File
) =>
  documentApi.upload(
    workspaceId,
    RESOURCES[kind],
    recordId,
    file,
    kind === 'purchase' ? 'invoice' : 'receipt'
  );

/**
 * Enregistre l'opération : un second envoi avec le même identifiant redonne la première. Le détail quitte
 * alors l'appareil ; seules restent les photos à joindre.
 */
async function record(draft: OfflineDraft): Promise<OfflineDraft> {
  try {
    const saved: Purchase | Expense = await catalogApi[RESOURCES[draft.kind]].save(
      draft.workspaceId,
      undefined,
      draft.payload,
      draft.id
    );
    return {
      ...draft,
      payload: {},
      values: {},
      products: [],
      state: 'sent',
      problem: undefined,
      record: { id: saved.id, code: saved.code },
    };
  } catch (error) {
    if (isPassing(error)) throw error;
    const { code, record: known } = toApiFailure(error);
    return {
      ...draft,
      state: code === 'ALREADY_RECORDED' && known ? 'conflict' : 'refused',
      problem: problemOf(error),
      record: known ?? undefined,
    };
  }
}

/** Joint les photos une à une. Un refus définitif est signalé sur la saisie, qui reste enregistrée. */
async function attach(
  draft: OfflineDraft,
  keep: (draft: OfflineDraft) => Promise<void>
): Promise<OfflineDraft> {
  let current = draft;
  for (const file of draft.files) {
    if (!current.record) break;
    let problem = current.problem;
    try {
      await attachFile(current, current.record.id, file);
    } catch (error) {
      if (isPassing(error)) throw error;
      problem = problemOf(error);
    }
    current = { ...current, problem, files: current.files.filter((other) => other !== file) };
    await keep(current);
  }
  return current;
}

/** Vrai s'il reste quelque chose à envoyer sans que la personne ait à décider. */
export const isToSend = ({ state, files }: OfflineDraft) =>
  state === 'waiting' || (state === 'sent' && files.length > 0);

/**
 * Envoie une saisie, étape par étape : chacune est gardée dès qu'elle est faite. Rejette si la suite doit
 * être retentée plus tard.
 */
export async function sendDraft(
  draft: OfflineDraft,
  keep: (draft: OfflineDraft) => Promise<void>
): Promise<OfflineDraft> {
  let current = draft;
  if (current.state === 'waiting') {
    current = { ...(await record(current)), updatedAt: Date.now() };
    await keep(current);
  }
  return current.state === 'sent' ? attach(current, keep) : current;
}
