import { useCallback, useRef } from 'react';
import { uuid } from '../utils/uuid';

/**
 * Clé d'envoi d'une saisie : la même à chaque essai, pour que l'API reconnaisse une demande déjà reçue ;
 * une nouvelle une fois la saisie enregistrée.
 */
export function useSendKey() {
  const current = useRef<string>();
  return useCallback(async <T>(send: (key: string) => Promise<T>): Promise<T> => {
    current.current ??= uuid();
    const result = await send(current.current);
    current.current = undefined;
    return result;
  }, []);
}
