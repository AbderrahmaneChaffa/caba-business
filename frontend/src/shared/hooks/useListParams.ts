import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Recherche, filtres et page d'une liste, conservés dans l'adresse : « retour » depuis une fiche
 * retrouve la liste telle qu'elle était, et l'adresse se partage.
 */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (changes: Record<string, string | number | undefined>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          // Un nouveau filtre repart de la première page
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );
  const get = useCallback((key: string) => params.get(key) ?? undefined, [params]);
  return { get, set, page: Math.max(1, Number(params.get('page')) || 1) };
}
