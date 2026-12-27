import { useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';

interface WeeklyBarsProps {
  title: string;
  weeks: { week: string; count: number }[];
  /** Haut de l'échelle, commun aux graphiques voisins pour qu'ils se comparent. */
  max: number;
}

const HEIGHT = 'h-32';

/** Nombre d'inscriptions par semaine. Une seule série : le titre la nomme, le tableau donne les chiffres. */
export function WeeklyBars({ title, weeks, max }: WeeklyBarsProps) {
  const { t, formatDate, formatNumber } = useI18n();
  const [hovered, setHovered] = useState<number | null>(null);
  const day = (week: string) =>
    formatDate(week, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const best = weeks.reduce((top, { count }, index) => {
    return count > (weeks[top]?.count ?? 0) ? index : top;
  }, 0);
  const active = hovered === null ? undefined : weeks[hovered];

  return (
    <figure className="card p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-semibold">{title}</span>
        {/* Place réservée : le graphique ne bouge pas au survol */}
        <span aria-hidden="true" className="min-h-5 text-sm text-neutral-600 dark:text-neutral-400">
          {active &&
            `${t('admin.weekOf', { date: day(active.week) })} : ${formatNumber(active.count)}`}
        </span>
      </figcaption>

      <div aria-hidden="true" onPointerLeave={() => setHovered(null)}>
        <div
          className={`mt-6 grid grid-cols-12 border-b border-neutral-300 dark:border-neutral-600 ${HEIGHT}`}
        >
          {weeks.map(({ week, count }, index) => (
            <div
              key={week}
              onPointerEnter={() => setHovered(index)}
              onPointerDown={() => setHovered(index)}
              className="flex h-full flex-col items-center justify-end px-px"
            >
              {count > 0 && (index === best || index === weeks.length - 1) && (
                <span className="mb-1 text-xs tabular-nums text-neutral-700 dark:text-neutral-300">
                  {formatNumber(count)}
                </span>
              )}
              {count > 0 && (
                <span
                  style={{ height: `${(count / max) * 80}%` }}
                  className={`block min-h-1 w-full max-w-6 rounded-t transition-colors ${
                    hovered === index
                      ? 'bg-teal-800 dark:bg-teal-200'
                      : 'bg-teal-600 dark:bg-teal-400'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-neutral-600 dark:text-neutral-400">
          <span>{weeks[0] && day(weeks[0].week)}</span>
          <span>{day(weeks[weeks.length - 1]?.week ?? '')}</span>
        </div>
      </div>

      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer py-1 text-neutral-600 dark:text-neutral-400">
          {t('admin.showTable')}
        </summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">{title}</caption>
          <tbody>
            {weeks.map(({ week, count }) => (
              <tr key={week} className="border-t border-neutral-200 dark:border-neutral-800">
                <th scope="row" className="py-1.5 text-start font-normal">
                  {t('admin.weekOf', { date: day(week) })}
                </th>
                <td className="py-1.5 text-end tabular-nums">{formatNumber(count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
