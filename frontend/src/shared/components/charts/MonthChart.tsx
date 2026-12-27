import { useState, type KeyboardEvent } from 'react';
import { clsx } from 'clsx';
import { useI18n } from '../../i18n/I18nProvider';
import { Money } from '../Money';
import { Legend } from './Legend';
import { axisTicks, barSpan } from './scale';
import { SERIES_COLORS } from './seriesColors';

const HEIGHT = 200;
const MONTH = { month: 'long', year: 'numeric', timeZone: 'UTC' } as const;

/**
 * Montants de chaque mois, deux séries au plus. Le survol, le toucher ou les flèches du clavier donnent
 * les valeurs exactes, que le tableau ou le rapport affiche aussi.
 */
export function MonthChart({
  label,
  series,
  months,
}: {
  label: string;
  series: string[];
  /** AAAA-MM, sans trou, et une valeur par série. */
  months: { month: string; values: string[] }[];
}) {
  const { t, formatNumber, formatDate, isRTL } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(months.flatMap(({ values }) => values.map(Number)));
  const [min = 0, max = 0] = [ticks[0], ticks[ticks.length - 1]];
  const shown = active === null ? undefined : months[active];

  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: isRTL ? -1 : 1, ArrowLeft: isRTL ? 1 : -1 }[event.key];
    if (event.key === 'Escape') setActive(null);
    if (!step) return;
    event.preventDefault();
    setActive((current) =>
      current === null
        ? months.length - 1
        : Math.min(months.length - 1, Math.max(0, current + step))
    );
  };

  /** Assez de place pour écrire un mois sous une barre sur n ? */
  const isLabelled = (index: number, places: number) =>
    (months.length - 1 - index) % Math.ceil(months.length / places) === 0;

  return (
    <div className="space-y-4">
      <Legend series={series} />
      <div
        role="img"
        aria-label={`${label}. ${t('chart.keys')}`}
        tabIndex={0}
        onKeyDown={move}
        onFocus={() => setActive((current) => current ?? months.length - 1)}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-4 dark:focus-visible:ring-offset-neutral-900"
      >
        <div className="grid text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
          {ticks.map((tick) => (
            <bdi
              key={tick}
              className="relative -mt-2 h-4 text-end leading-4 [grid-area:1/1]"
              style={{ top: HEIGHT - ((tick - min) / (max - min || 1)) * HEIGHT }}
            >
              {formatNumber(tick, Math.abs(max) >= 10_000 ? { notation: 'compact' } : {})}
            </bdi>
          ))}
        </div>

        <div className="relative">
          {ticks.map((tick) => (
            <span
              key={tick}
              className={clsx(
                'absolute inset-x-0 h-px',
                tick === 0
                  ? 'bg-neutral-400 dark:bg-neutral-500'
                  : 'bg-neutral-200 dark:bg-neutral-800'
              )}
              style={{ top: HEIGHT - ((tick - min) / (max - min || 1)) * HEIGHT }}
            />
          ))}
          <div className="relative flex">
            {months.map(({ month, values }, index) => (
              <div
                key={month}
                onPointerEnter={() => setActive(index)}
                onPointerDown={() => setActive(index)}
                className="min-w-0 flex-1"
              >
                <div
                  className={clsx(
                    'relative flex justify-center gap-0.5 px-[15%]',
                    index === active && 'bg-neutral-500/10'
                  )}
                  style={{ height: HEIGHT }}
                >
                  {values.map((value, position) => {
                    const { start, size } = barSpan(Number(value), min, max);
                    return (
                      <span key={series[position]} className="relative max-w-6 flex-1">
                        <span
                          className={clsx(
                            'absolute inset-x-0',
                            Number(value) < 0 ? 'rounded-b' : 'rounded-t',
                            SERIES_COLORS[position]
                          )}
                          // Une valeur minuscule reste visible, une valeur nulle ne dessine rien
                          style={{
                            [Number(value) < 0 ? 'top' : 'bottom']:
                              `${Number(value) < 0 ? 100 - start - size : start}%`,
                            height: `${size}%`,
                            minHeight: Number(value) === 0 ? 0 : 2,
                          }}
                        />
                      </span>
                    );
                  })}
                </div>
                <div className="relative mt-2 h-9 text-xs leading-4 text-neutral-500 dark:text-neutral-400">
                  <span
                    className={clsx(
                      'absolute start-1/2 -translate-x-1/2 whitespace-nowrap text-center rtl:translate-x-1/2',
                      !isLabelled(index, 5) && 'max-sm:hidden',
                      !isLabelled(index, 12) && 'sm:hidden'
                    )}
                  >
                    {formatDate(`${month}-01`, { month: 'short', timeZone: 'UTC' })}
                    <span className="block">{month.slice(0, 4)}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>

          {shown && active !== null && (
            <div
              className={clsx(
                'pointer-events-none absolute top-0 z-10 w-max max-w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-800',
                // Du côté où il reste de la place
                active < months.length / 2 ? 'ms-2' : 'me-2'
              )}
              style={
                active < months.length / 2
                  ? { insetInlineStart: `${((active + 1) / months.length) * 100}%` }
                  : { insetInlineEnd: `${((months.length - active) / months.length) * 100}%` }
              }
            >
              <p className="text-neutral-600 dark:text-neutral-400">
                {formatDate(`${shown.month}-01`, MONTH)}
              </p>
              {series.map((name, index) => (
                <p key={name} className="flex items-center gap-2">
                  <span className={clsx('h-0.5 w-3 rounded', SERIES_COLORS[index])} />
                  <strong className="font-semibold">
                    <Money value={shown.values[index] ?? '0'} ordinary />
                  </strong>
                  <span className="text-neutral-600 dark:text-neutral-400">{name}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {shown &&
          `${formatDate(`${shown.month}-01`, MONTH)} : ${shown.values
            .map((value, index) => `${series[index]} ${formatNumber(Number(value))}`)
            .join(', ')}`}
      </p>
    </div>
  );
}
