import type { Product } from '../types';

/** Autant que l'API en propose à la fois. */
const LIMIT = 20;

/** Sans accents ni majuscules. */
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Recherche dans des produits déjà chargés : nom dans chaque langue, code ou code-barres. */
export function searchProducts(products: Product[], search: string): Product[] {
  const wanted = plain(search.trim());
  return products
    .filter(({ name, name_fr, name_ar, code, barcode }) =>
      [name, name_fr, name_ar, code, barcode].some((text) => text && plain(text).includes(wanted))
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, LIMIT);
}
