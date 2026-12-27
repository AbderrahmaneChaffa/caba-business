import { SERIES_COLORS } from './seriesColors';

/** Inutile pour une seule série : le titre du graphique dit déjà ce qu'il montre. */
export function Legend({ series }: { series: string[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-700 dark:text-neutral-300">
      {series.map((name, index) => (
        <li key={name} className="flex items-center gap-2">
          <span aria-hidden="true" className={`h-3 w-3 rounded-sm ${SERIES_COLORS[index] ?? ''}`} />
          {name}
        </li>
      ))}
    </ul>
  );
}
