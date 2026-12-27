import { forwardRef, type SelectHTMLAttributes } from 'react';
import { useTripOptions } from '../hooks/useCatalog';
import { useI18n } from '../i18n/I18nProvider';
import { SelectField } from './SelectField';

type TripSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  error?: string | undefined;
  hint?: string;
  className?: string;
  /** Voyage déjà choisi, gardé dans la liste même s'il est annulé. */
  current?: string | null | undefined;
};

/** Voyage auquel rattacher une opération. Les voyages annulés n'en acceptent plus. */
export const TripSelect = forwardRef<HTMLSelectElement, TripSelectProps>(function TripSelect(
  { current, ...props },
  ref
) {
  const { t } = useI18n();
  const trips = useTripOptions();
  return (
    <SelectField
      ref={ref}
      label={t('trip.trip')}
      // La liste arrive après le formulaire : sans clé, la valeur initiale serait perdue
      key={trips.data ? 'ready' : 'loading'}
      {...props}
    >
      <option value="">{t('trip.none')}</option>
      {trips.data
        ?.filter(({ id, status }) => status !== 'cancelled' || id === current)
        .map(({ id, code, name }) => (
          <option key={id} value={id}>
            {name} ({code})
          </option>
        ))}
    </SelectField>
  );
});
