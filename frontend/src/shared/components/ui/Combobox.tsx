import { forwardRef, useRef, useState, type KeyboardEvent } from 'react';
import { clsx } from 'clsx';
import { ChevronsUpDown, Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { OptionLabel } from './OptionLabel';
import { OptionList } from './OptionList';
import type { Option, OptionSource } from './options';
import { Popup } from './Popup';
import { TRIGGER, TRIGGER_ERROR } from './styles';
import { useControl, type ControlHandle, type ControlProps } from './useControl';

export interface ComboboxProps extends ControlProps {
  /** Nom du champ, lu par les lecteurs d'écran et affiché en titre sur téléphone. */
  label: string;
  options: Option[];
  source?: OptionSource | undefined;
  placeholder?: string | undefined;
  emptyText?: string | undefined;
  id?: string | undefined;
  className?: string | undefined;
  invalid?: boolean | undefined;
  'aria-label'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

/**
 * Liste longue ou venue de l'API : pays, devises, fournisseurs, clients. On y cherche par nom, par code, avec ou
 * sans accents ; taper une lettre sur le champ fermé ouvre la recherche.
 */
export const Combobox = forwardRef<ControlHandle, ComboboxProps>(function Combobox(
  { label, options, source, placeholder, emptyText, id, className, invalid, disabled, ...props },
  ref
) {
  const { t } = useI18n();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<{ focus: () => void }>(null);
  const [open, setOpen] = useState(false);
  const [startWith, setStartWith] = useState('');
  const { value, change, blur } = useControl(ref, props, '', () => trigger.current?.focus());
  const selected = options.find((option) => option.value === value);
  // Une valeur dont la liste n'est pas encore arrivée est gardée : elle s'affichera avec son nom
  const waiting = !selected && !!source?.isPending;

  const show = (next: boolean, letter = '') => {
    setStartWith(letter);
    setOpen(next);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const typed = event.key.length === 1 && event.key !== ' ';
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!typed && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    show(true, typed ? event.key : '');
  };

  return (
    <Popup
      open={open}
      onOpenChange={show}
      title={label}
      focusOnOpen={() => list.current?.focus()}
      className="w-[max(var(--radix-popover-trigger-width),17rem)]"
      trigger={
        <button
          ref={trigger}
          type="button"
          role="combobox"
          id={id}
          disabled={disabled}
          onBlur={() => !open && blur()}
          onKeyDown={onKeyDown}
          aria-label={props['aria-label']}
          aria-describedby={props['aria-describedby']}
          aria-invalid={invalid || undefined}
          aria-busy={waiting || undefined}
          data-value={value}
          className={clsx(TRIGGER, invalid && TRIGGER_ERROR, className)}
        >
          {selected ? (
            <OptionLabel option={selected} muted={value === ''} />
          ) : (
            <span className="min-w-0 flex-1 truncate text-neutral-500 dark:text-neutral-400">
              {waiting ? t('common.loading') : (placeholder ?? t('common.choose'))}
            </span>
          )}
          {waiting ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <ChevronsUpDown
              className="h-4 w-4 shrink-0 text-neutral-500 dark:text-neutral-400"
              aria-hidden="true"
            />
          )}
        </button>
      }
    >
      <OptionList
        ref={list}
        label={label}
        options={options}
        selected={value ? [value] : []}
        startWith={startWith}
        source={source}
        emptyText={emptyText}
        onPick={(next) => {
          change(next);
          setOpen(false);
        }}
      />
    </Popup>
  );
});
