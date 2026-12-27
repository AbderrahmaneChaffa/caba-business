import { useEffect, useState } from 'react';

/** Valeur une fois la frappe arrêtée : l'API n'est pas interrogée à chaque touche. */
export function useDebounced<T>(value: T, delay = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
