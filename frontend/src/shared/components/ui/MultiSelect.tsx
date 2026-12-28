import { forwardRef, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ChevronsUpDown } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Button } from '../Button';
import type { ComboboxProps } from './Combobox';
import { OptionList } from './OptionList';
import { Popup } from './Popup';
import { TRIGGER, TRIGGER_ERROR } from './styles';
import { useControl, type ControlHandle, type ControlProps } from './useControl';

/** Au-delà, le champ dit combien plutôt que d'énumérer. */
const NAMED = 3;
const NONE: string[] = [];

export type MultiSelectProps = Omit<ComboboxProps, keyof ControlProps> & ControlProps<string[]>;

/** Plusieurs possibilités à la fois. La liste reste ouverte pendant que l'on coche. */
export const MultiSelect = forwardRef<ControlHandle<string[]>, MultiSelectProps>(
  function MultiSelect(
    { label, options, source, placeholder, emptyText, id, className, invalid, disabled, ...props },
    ref
  ) {
    const { t } = useI18n();
    const trigger = useRef<HTMLButtonElement>(null);
    const list = useRef<{ focus: () => void }>(null);
    const [open, setOpen] = useState(false);
    const { value, change, blur } = useControl(ref, props, NONE, () => trigger.current?.focus());
    // Dans l'ordre de la liste, pas dans celui où on les a cochées
    const ordered = (values: string[]) =>
      options.filter((option) => values.includes(option.value)).map((option) => option.value);
    const names = options
      .filter((option) => value.includes(option.value))
      .map((option) => option.label);

    return (
      <Popup
        open={open}
        onOpenChange={setOpen}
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
            aria-label={props['aria-label']}
            aria-describedby={props['aria-describedby']}
            aria-invalid={invalid || undefined}
            data-value={value.join(',')}
            className={clsx(TRIGGER, invalid && TRIGGER_ERROR, className)}
          >
            <span
              className={clsx(
                'min-w-0 flex-1 truncate',
                names.length === 0 && 'text-neutral-500 dark:text-neutral-400'
              )}
            >
              {names.length === 0
                ? (placeholder ?? t('common.choose'))
                : names.length <= NAMED
                  ? names.join(', ')
                  : t('select.count', { count: names.length })}
            </span>
            <ChevronsUpDown
              className="h-4 w-4 shrink-0 text-neutral-500 dark:text-neutral-400"
              aria-hidden="true"
            />
          </button>
        }
      >
        <OptionList
          ref={list}
          multiple
          label={label}
          options={options}
          selected={value}
          source={source}
          emptyText={emptyText}
          onPick={(picked) =>
            change(
              ordered(
                value.includes(picked)
                  ? value.filter((item) => item !== picked)
                  : [...value, picked]
              )
            )
          }
        />
        <div className="flex justify-between gap-2 border-t border-neutral-200 p-1.5 dark:border-neutral-700">
          <Button
            variant="ghost"
            size="sm"
            disabled={value.length === options.length}
            onClick={() => change(options.map((option) => option.value))}
          >
            {t('select.all')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={value.length === 0}
            onClick={() => change(NONE)}
          >
            {t('select.none')}
          </Button>
        </div>
      </Popup>
    );
  }
);
