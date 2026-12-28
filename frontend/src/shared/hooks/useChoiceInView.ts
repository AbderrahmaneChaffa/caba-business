import { useEffect, useRef } from 'react';

/**
 * Barre défilante dont le choix actif reste visible : sur un téléphone, il peut se trouver hors du bord.
 * `watched` change quand le choix, ou la largeur des boutons, change.
 */
export function useChoiceInView(selector: string, watched: string | undefined) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const choice = bar.current?.querySelector<HTMLElement>(selector);
    if (!bar.current || !choice) return;
    const { left, right } = choice.getBoundingClientRect();
    const edges = bar.current.getBoundingClientRect();
    if (right > edges.right) bar.current.scrollLeft += right - edges.right;
    else if (left < edges.left) bar.current.scrollLeft += left - edges.left;
  }, [selector, watched]);
  return bar;
}
