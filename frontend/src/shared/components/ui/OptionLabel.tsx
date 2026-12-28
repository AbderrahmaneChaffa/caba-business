import { clsx } from 'clsx';
import type { Option } from './options';

/** Symbole, libellé et précision d'une possibilité, dans la liste comme dans le champ fermé. */
export function OptionLabel({ option, muted = false }: { option: Option; muted?: boolean }) {
  return (
    <span
      className={clsx(
        'flex min-w-0 flex-1 items-center gap-2.5',
        // « Choisir… », « Non précisé » : rien n'est encore décidé
        muted && 'text-neutral-500 dark:text-neutral-400'
      )}
    >
      {option.icon && (
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 text-neutral-500 dark:text-neutral-400"
        >
          {option.icon}
        </span>
      )}
      <span className="min-w-0 truncate">{option.label}</span>
      {option.hint && (
        <bdi className="shrink-0 text-xs text-neutral-500 dark:text-neutral-400">{option.hint}</bdi>
      )}
    </span>
  );
}
