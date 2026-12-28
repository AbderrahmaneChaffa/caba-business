import type { ReactNode } from 'react';
import { plainText } from '../../utils/plainText';

/** Une possibilité d'une liste. La valeur est celle que l'API attend ; vide, elle veut dire « aucun choix ». */
export interface Option {
  value: string;
  label: string;
  /** Drapeau ou symbole, affiché devant le libellé. */
  icon?: ReactNode;
  /** Précision affichée à côté : code, symbole, ville. Elle sert aussi à la recherche. */
  hint?: string | undefined;
  /** Autres mots qui doivent faire trouver cette possibilité. */
  keywords?: string | undefined;
  /** Titre sous lequel la ranger. */
  group?: string | undefined;
  disabled?: boolean | undefined;
}

/** Chargement d'une liste par l'API : le résultat d'une lecture React Query convient tel quel. */
export interface OptionSource {
  isPending: boolean;
  isError: boolean;
  refetch: () => unknown;
}

/**
 * Possibilités qui contiennent tous les mots cherchés, celles qui commencent ainsi d'abord. L'ordre d'origine
 * est gardé entre deux possibilités aussi proches l'une que l'autre.
 */
export function searchOptions(options: Option[], search: string): Option[] {
  const words = plainText(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const wanted = words.join(' ');
  return options
    .filter(({ value }) => value !== '')
    .map((option) => {
      const label = plainText(option.label);
      const text = plainText([option.label, option.hint, option.keywords].join(' '));
      const found = words.every((word) => text.includes(word));
      return { option, rank: !found ? -1 : label.startsWith(wanted) ? 0 : 1 };
    })
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map(({ option }) => option);
}

/** Possibilités rangées sous leur titre, dans l'ordre où les titres apparaissent. */
export function groupOptions(options: Option[]) {
  const groups = new Map<string, Option[]>();
  for (const option of options) {
    const title = option.group ?? '';
    groups.set(title, [...(groups.get(title) ?? []), option]);
  }
  return [...groups].map(([title, items]) => ({ title, items }));
}

const NOTHING = '__nothing__';
/** Les briques Radix et cmdk réservent la valeur vide : elle voyage sous un autre nom entre elles et nous. */
export const toItemValue = (value: string) => value || NOTHING;
export const fromItemValue = (value: string) => (value === NOTHING ? '' : value);
