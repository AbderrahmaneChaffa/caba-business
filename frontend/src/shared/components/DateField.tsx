import { forwardRef, useId, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { displayDate } from '../utils/dates';
import { todayIn } from '../utils/forms';
import { FieldShell, type FieldInfo } from './FieldShell';
import { DateInput, type DateInputProps } from './ui/DateInput';
import { useControl, type ControlHandle } from './ui/useControl';

type DateFieldProps = Omit<DateInputProps, 'id' | 'invalid' | 'aria-describedby' | 'onProblem'> &
  FieldInfo;

/** Date d'un formulaire, tapée ou choisie dans le calendrier. */
export const DateField = forwardRef<ControlHandle, DateFieldProps>(function DateField(
  { label, error, hint, className, ...props },
  ref
) {
  const { t } = useI18n();
  const [problem, setProblem] = useState(false);
  const invalidText = t('date.invalid', { date: displayDate(todayIn(undefined)) });
  return (
    <FieldShell
      label={label}
      error={problem ? invalidText : error}
      hint={hint}
      className={className}
    >
      {({ 'aria-invalid': invalid, ...control }) => (
        <DateInput
          ref={ref}
          label={label}
          invalid={invalid}
          onProblem={setProblem}
          {...control}
          {...props}
        />
      )}
    </FieldShell>
  );
});

/** Date et heure, au format d'un champ natif : AAAA-MM-JJThh:mm. */
export const DateTimeField = forwardRef<ControlHandle, DateFieldProps>(function DateTimeField(
  { label, error, hint, className, name, value, onChange, onBlur, ...props },
  ref
) {
  const { t } = useI18n();
  const control = useControl(ref, { name, value, onChange, onBlur }, '', () =>
    document.getElementById(id)?.focus()
  );
  const [date = '', time = ''] = control.value.split('T');
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="flex gap-2">
        <DateInput
          {...props}
          id={id}
          label={label}
          value={date}
          invalid={!!error}
          onChange={({ target }) =>
            control.change(target.value && `${target.value}T${time || '00:00'}`)
          }
          onBlur={control.blur}
          className="min-w-0 flex-1"
        />
        <input
          type="time"
          aria-label={t('date.time', { name: label })}
          value={time}
          disabled={date === ''}
          onChange={(event) => control.change(`${date}T${event.target.value || '00:00'}`)}
          onBlur={control.blur}
          className="input h-11 w-28 shrink-0 py-0"
        />
      </div>
      {(error || hint) && (
        <p className={`mt-1.5 ${error ? 'form-field-error' : 'form-field-hint'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
});
