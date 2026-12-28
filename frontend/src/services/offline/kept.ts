import { hashKey, type QueryKey } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { DeviceError, toApiFailure } from '../api/errors';
import { answerStore } from './store';

/**
 * Lecture au serveur ; sans réponse de sa part, ce que l'appareil a gardé. « saved » rend une valeur
 * enveloppée : une liste gardée vide n'est pas une liste absente.
 */
export async function readOrRecall<T>(
  read: () => Promise<T>,
  saved: () => Promise<{ data: T } | undefined>
): Promise<T> {
  let failure: unknown = new DeviceError();
  if (navigator.onLine) {
    try {
      return await read();
    } catch (error) {
      // Une réponse du serveur, même un refus, l'emporte sur ce qui a été gardé
      if (toApiFailure(error).code !== 'NETWORK') throw error;
      failure = error;
    }
  }
  const answer = await saved();
  if (!answer) throw failure;
  return answer.data;
}

/**
 * Garde une réponse sur l'appareil. Seulement si la personne a coché « Se souvenir de moi » : c'est ainsi
 * qu'elle déclare que l'appareil est le sien. Tout est effacé à la fermeture de la session.
 */
export const remember = async (queryKey: QueryKey, data: unknown) => {
  if (useAuthStore.getState().remember) await answerStore.put(hashKey(queryKey), data);
};

export const recall = <T>(queryKey: QueryKey) =>
  answerStore.get(hashKey(queryKey)) as Promise<{ data: T; savedAt: number } | undefined>;

/** Lecture dont la dernière réponse reste sur l'appareil, pour saisir sans connexion. */
export const kept = <T>(queryKey: QueryKey, read: () => Promise<T>) => ({
  queryKey,
  // La requête s'exécute aussi hors connexion : elle lit alors ce qui a été gardé
  networkMode: 'always' as const,
  queryFn: () =>
    readOrRecall(
      async () => {
        const data = await read();
        await remember(queryKey, data);
        return data;
      },
      () => recall<T>(queryKey)
    ),
});

// Rien de ce compte ne doit rester à la personne suivante
useAuthStore.subscribe((state, previous) => {
  if (state.sessionId !== previous.sessionId) void answerStore.clear();
});
