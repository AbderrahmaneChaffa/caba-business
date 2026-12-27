/**
 * Textes d'un module, dans les trois langues côte à côte. Une clé oubliée dans une langue
 * ne compile pas.
 */
export function translations<K extends string>(
  fr: Record<K, string>,
  en: Record<NoInfer<K>, string>,
  ar: Record<NoInfer<K>, string>
) {
  return { fr, en, ar };
}
