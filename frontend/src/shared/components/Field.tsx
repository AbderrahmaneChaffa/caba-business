import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { Eye, EyeOff } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { FieldShell, type FieldInfo } from './FieldShell';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & FieldInfo;

/** Champ de saisie sur une ligne. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, hint, className, type = 'text', ...props },
  ref
) {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';

  return (
    <FieldShell label={label} error={error} hint={hint} className={className}>
      {(control) => (
        <div className="relative">
          <input
            ref={ref}
            type={isPassword && revealed ? 'text' : type}
            className={clsx('input min-h-11', error && 'input-error', isPassword && 'pe-12')}
            {...control}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setRevealed((value) => !value)}
              aria-label={t(revealed ? 'auth.hidePassword' : 'auth.showPassword')}
              aria-pressed={revealed}
              className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              {revealed ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      )}
    </FieldShell>
  );
});

/** Nombre décimal : clavier numérique sur téléphone, virgule ou point acceptés. */
export const DecimalField = forwardRef<HTMLInputElement, FieldProps>(
  function DecimalField(props, ref) {
    return <Field ref={ref} inputMode="decimal" autoComplete="off" dir="ltr" {...props} />;
  }
);
