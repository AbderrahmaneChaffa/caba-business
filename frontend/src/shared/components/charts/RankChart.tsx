import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Money } from '../Money';
import { Legend } from './Legend';
import { barSpan } from './scale';
import { SERIES_COLORS } from './seriesColors';

/** Montants comparés d'une ligne à l'autre, deux séries au plus. Chaque barre porte sa valeur. */
export function RankChart({
  label,
  series,
  rows,
}: {
  label: string;
  series: string[];
  /** « isRest » : ce que les autres lignes ne montrent pas, en gris. */
  rows: { key: string; name: ReactNode; values: string[]; isRest?: boolean }[];
}) {
  const all = rows.flatMap(({ values }) => values.map(Number));
  const [min, max] = [Math.min(0, ...all), Math.max(0, ...all)];

  return (
    <div className="space-y-4">
      <Legend series={series} />
      <ul
        aria-label={label}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]"
      >
        {rows.map(({ key, name, values, isRest }) => (
          <li key={key} className="contents">
            <div className="col-span-2 mt-3 min-w-0 break-words sm:col-span-1 sm:my-1.5">
              {name}
            </div>
            <div aria-hidden="true" className="space-y-0.5 sm:my-1.5">
              {values.map((value, index) => {
                const { start, size } = barSpan(Number(value), min, max);
                return (
                  <div key={series[index]} className="flex h-5 items-center">
                    <div className="relative h-3 flex-1">
                      <span
                        className={clsx(
                          'absolute inset-y-0',
                          Number(value) < 0 ? 'rounded-s' : 'rounded-e',
                          isRest ? 'bg-neutral-400 dark:bg-neutral-500' : SERIES_COLORS[index]
                        )}
                        style={{
                          insetInlineStart: `${start}%`,
                          width: `${size}%`,
                          minWidth: Number(value) === 0 ? 0 : 2,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="space-y-0.5 text-end sm:my-1.5">
              {values.map((value, index) => (
                <span key={series[index]} className="block h-5 leading-5">
                  {series.length > 1 && <span className="sr-only">{series[index]} </span>}
                  <Money value={value} />
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
