import { useAmounts } from '../../shared/hooks/useAmounts';
import { useReferenceNames } from '../../shared/hooks/useReferenceNames';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { Trip } from '../../shared/types';

/** Destination et dates d'un voyage, en toutes lettres. */
export function useTripText() {
  const { t } = useI18n();
  const names = useReferenceNames();
  const { day } = useAmounts();
  return {
    destination: (trip: Trip) =>
      [trip.destination_city, trip.destination_country && names.country(trip.destination_country)]
        .filter(Boolean)
        .join(', '),
    dates: ({ departure_date, return_date }: Trip) =>
      departure_date
        ? [departure_date, return_date]
            .filter((date) => date !== null)
            .map(day)
            .join(' – ')
        : t('trip.noDates'),
  };
}
