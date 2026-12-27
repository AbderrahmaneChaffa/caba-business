import { useId, type ReactNode } from 'react';

export interface FieldInfo {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
}

interface ControlProps {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

/** Libellé, aide et erreur d'un champ, reliés au contrôle pour les lecteurs d'écran. */
export function FieldShell({
  label,
  error,
  hint,
  className,
  children,
}: FieldInfo & { className?: string | undefined; children: (props: ControlProps) => ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
      })}
      {error ? (
        <p id={`${id}-error`} className="form-field-error mt-1.5">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="form-field-hint mt-1.5">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
