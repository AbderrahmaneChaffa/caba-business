import { clsx } from 'clsx';
import { useChoiceInView } from '../hooks/useChoiceInView';

interface Segment<T extends string> {
  value: T;
  label: string;
  /** Nombre d'éléments, montré s'il n'est pas nul. */
  count?: number | undefined;
  /** Ce groupe attend une réponse. */
  isUrgent?: boolean;
}

/** Quelques groupes d'une même liste, tous visibles : un appui suffit pour en changer. */
export function Segmented<T extends string>({
  label,
  segments,
  value,
  onChange,
}: {
  label: string;
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const counts = segments.map(({ count }) => count ?? 0).join();
  const bar = useChoiceInView('[aria-pressed=true]', `${value} ${counts}`);
  return (
    <div
      ref={bar}
      role="group"
      aria-label={label}
      className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1 dark:bg-neutral-800 sm:w-fit"
    >
      {segments.map((segment) => (
        <button
          key={segment.value}
          type="button"
          aria-pressed={segment.value === value}
          onClick={() => onChange(segment.value)}
          className={clsx(
            'inline-flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors',
            segment.value === value
              ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-950 dark:text-white'
              : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
          )}
        >
          {segment.label}{' '}
          {!!segment.count && (
            <span
              className={clsx(
                'min-w-5 rounded-full px-1.5 text-center text-xs font-semibold leading-5',
                segment.isUrgent
                  ? 'bg-amber-200 text-amber-900 dark:bg-amber-800 dark:text-amber-50'
                  : 'bg-neutral-200 text-neutral-800 dark:bg-neutral-700 dark:text-neutral-100'
              )}
            >
              {segment.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
