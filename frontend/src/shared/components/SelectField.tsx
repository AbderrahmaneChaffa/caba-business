import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { FieldShell, type FieldInfo } from './FieldShell';
import { Combobox, type ComboboxProps } from './ui/Combobox';
import { MultiSelect, type MultiSelectProps } from './ui/MultiSelect';
import { Select, type SelectProps } from './ui/Select';
import type { ControlHandle } from './ui/useControl';

type Managed = 'id' | 'label' | 'invalid' | 'aria-describedby';

/** Liste courte et fermée : statut, type, raison. */
export const SelectField = forwardRef<ControlHandle, Omit<SelectProps, Managed> & FieldInfo>(
  function SelectField({ label, error, hint, className, ...props }, ref) {
    return (
      <FieldShell label={label} error={error} hint={hint} className={className}>
        {({ 'aria-invalid': invalid, ...control }) => (
          <Select ref={ref} invalid={invalid} {...control} {...props} />
        )}
      </FieldShell>
    );
  }
);

/** Liste longue ou venue de l'API, avec recherche : pays, devise, fournisseur, client, voyage. */
export const ComboboxField = forwardRef<ControlHandle, Omit<ComboboxProps, Managed> & FieldInfo>(
  function ComboboxField({ label, error, hint, className, ...props }, ref) {
    return (
      <FieldShell label={label} error={error} hint={hint} className={className}>
        {({ 'aria-invalid': invalid, ...control }) => (
          <Combobox ref={ref} label={label} invalid={invalid} {...control} {...props} />
        )}
      </FieldShell>
    );
  }
);

/** Plusieurs choix dans une même liste. */
export const MultiSelectField = forwardRef<
  ControlHandle<string[]>,
  Omit<MultiSelectProps, Managed> & FieldInfo
>(function MultiSelectField({ label, error, hint, className, ...props }, ref) {
  return (
    <FieldShell label={label} error={error} hint={hint} className={className}>
      {({ 'aria-invalid': invalid, ...control }) => (
        <MultiSelect ref={ref} label={label} invalid={invalid} {...control} {...props} />
      )}
    </FieldShell>
  );
});

export const TextareaField = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & FieldInfo
>(function TextareaField({ label, error, hint, className, ...props }, ref) {
  return (
    <FieldShell label={label} error={error} hint={hint} className={className}>
      {(control) => (
        <textarea
          ref={ref}
          rows={3}
          className={clsx('input', error && 'input-error')}
          {...control}
          {...props}
        />
      )}
    </FieldShell>
  );
});
