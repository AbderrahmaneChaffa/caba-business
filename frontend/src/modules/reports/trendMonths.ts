import { monthsBetween } from '../../shared/components/charts/scale';
import type { ReportRow } from '../../shared/types';

/**
 * L'API ne donne que les mois où il s'est passé quelque chose : les autres valent zéro, du premier mois
 * connu à la fin de la période, sans dépasser le mois en cours.
 */
export function trendMonths(
  rows: ReportRow[],
  keys: string[],
  lastAsked: string,
  thisMonth: string
): { month: string; values: string[] }[] {
  const known = new Map(rows.map(({ id, values }) => [id ?? '', values]));
  const ids = [...known.keys()].sort();
  const [first, lastKnown] = [ids[0], ids[ids.length - 1]];
  if (!first || !lastKnown) return [];
  const end = lastAsked < thisMonth ? lastAsked : thisMonth;
  const valuesOf = (month: string) => keys.map((key) => String(known.get(month)?.[key] ?? '0'));
  const months = monthsBetween(first, end > lastKnown ? end : lastKnown);
  // Le résultat contient tous les mois de la période, même ceux d'avant la première opération
  const start = months.findIndex((month) => valuesOf(month).some((value) => /[1-9]/.test(value)));
  return start < 0 ? [] : months.slice(start).map((month) => ({ month, values: valuesOf(month) }));
}
