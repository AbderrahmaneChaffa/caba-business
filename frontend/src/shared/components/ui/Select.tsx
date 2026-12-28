import { forwardRef, useRef } from 'react';
import * as Primitive from '@radix-ui/react-select';
import { clsx } from 'clsx';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { OptionLabel } from './OptionLabel';
import { fromItemValue, groupOptions, toItemValue, type Option } from './options';
import { GROUP_TITLE, ITEM, PANEL, TRIGGER, TRIGGER_ERROR } from './styles';
import { useControl, type ControlHandle, type ControlProps } from './useControl';

export interface SelectProps extends ControlProps {
  options: Option[];
  /** Texte affiché tant que rien n'est choisi. */
  placeholder?: string | undefined;
  id?: string | undefined;
  className?: string | undefined;
  invalid?: boolean | undefined;
  'aria-label'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

/**
 * Liste courte et connue d'avance : statut, tri, type. Tout tient à l'écran, sans recherche.
 * Pour une longue liste, ou une liste venue de l'API, voir `Combobox`.
 */
export const Select = forwardRef<ControlHandle, SelectProps>(function Select(
  { options, placeholder, id, className, invalid, disabled, ...props },
  ref
) {
  const { t, isRTL } = useI18n();
  const trigger = useRef<HTMLButtonElement>(null);
  const { value, change, blur } = useControl(ref, props, '', () => trigger.current?.focus());
  const selected = options.find((option) => option.value === value);

  return (
    <Primitive.Root
      dir={isRTL ? 'rtl' : 'ltr'}
      value={selected ? toItemValue(value) : ''}
      onValueChange={(next) => change(fromItemValue(next))}
      disabled={disabled ?? false}
    >
      <Primitive.Trigger
        ref={trigger}
        id={id}
        onBlur={blur}
        aria-label={props['aria-label']}
        aria-describedby={props['aria-describedby']}
        aria-invalid={invalid || undefined}
        data-value={value}
        className={clsx(TRIGGER, invalid && TRIGGER_ERROR, className)}
      >
        {/* Le contenu vient de nous : Radix ne le connaît qu'une fois la liste ouverte */}
        <Primitive.Value asChild>
          {selected ? (
            <span className="flex min-w-0 flex-1">
              <OptionLabel option={selected} muted={value === ''} />
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-neutral-500 dark:text-neutral-400">
              {placeholder ?? t('common.choose')}
            </span>
          )}
        </Primitive.Value>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-neutral-500 transition-transform group-data-[state=open]:rotate-180 dark:text-neutral-400"
          aria-hidden="true"
        />
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={8}
          className={clsx(
            PANEL,
            'max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1rem)]'
          )}
        >
          <Primitive.ScrollUpButton className="flex h-6 items-center justify-center">
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </Primitive.ScrollUpButton>
          <Primitive.Viewport className="p-1.5">
            {groupOptions(options).map(({ title, items }) => (
              <Primitive.Group key={title}>
                {title && <Primitive.Label className={GROUP_TITLE}>{title}</Primitive.Label>}
                {items.map((option) => (
                  <Primitive.Item
                    key={option.value}
                    value={toItemValue(option.value)}
                    disabled={option.disabled ?? false}
                    textValue={option.label}
                    data-option={option.value}
                    className={clsx(
                      ITEM,
                      'data-[disabled]:pointer-events-none data-[highlighted]:bg-neutral-100 data-[disabled]:opacity-50 dark:data-[highlighted]:bg-neutral-800'
                    )}
                  >
                    <Primitive.ItemText asChild>
                      <span className="flex min-w-0 flex-1">
                        <OptionLabel option={option} />
                      </span>
                    </Primitive.ItemText>
                    <Primitive.ItemIndicator className="absolute end-2.5">
                      <Check
                        className="h-4 w-4 text-teal-700 dark:text-teal-400"
                        aria-hidden="true"
                      />
                    </Primitive.ItemIndicator>
                  </Primitive.Item>
                ))}
              </Primitive.Group>
            ))}
          </Primitive.Viewport>
          <Primitive.ScrollDownButton className="flex h-6 items-center justify-center">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </Primitive.ScrollDownButton>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
