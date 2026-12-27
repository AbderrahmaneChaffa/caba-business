import { forwardRef, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { FieldShell, type FieldInfo } from './FieldShell';

/** Liste native : clavier, recherche et affichage du téléphone sont ceux que l'utilisateur connaît. */
export const SelectField = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & FieldInfo
>(function SelectField({ label, error, hint, className, children, ...props }, ref) {
  return (
    <FieldShell label={label} error={error} hint={hint} className={className}>
      {(control) => (
        <select
          ref={ref}
          className={clsx('input h-11 py-0', error && 'input-error')}
          {...control}
          {...props}
        >
          {children}
        </select>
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
