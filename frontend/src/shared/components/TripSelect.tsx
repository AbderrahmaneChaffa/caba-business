import { forwardRef } from 'react';
import { useTripOptions } from '../hooks/useCatalog';
import { useOptionBuilders } from '../hooks/useOptionBuilders';
import { useI18n } from '../i18n/I18nProvider';
import { ComboboxField } from './SelectField';
import type { ControlHandle, ControlProps } from './ui/useControl';

type TripSelectProps = ControlProps & {
  error?: string | undefined;
  hint?: string;
  className?: string;
  /** Voyage déjà choisi, gardé dans la liste même s'il est annulé. */
  current?: string | null | undefined;
};

/** Voyage auquel rattacher une opération. Les voyages annulés n'en acceptent plus. */
export const TripSelect = forwardRef<ControlHandle, TripSelectProps>(function TripSelect(
  { current, ...props },
  ref
) {
  const { t } = useI18n();
  const option = useOptionBuilders();
  const trips = useTripOptions();
  return (
    <ComboboxField
      ref={ref}
      label={t('trip.trip')}
      source={trips}
      options={[
        { value: '', label: t('trip.none') },
        ...(trips.data ?? [])
          .filter(({ id, status }) => status !== 'cancelled' || id === current)
          .map(option.trip),
      ]}
      {...props}
    />
  );
});
