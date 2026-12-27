import { useMemo } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';

/** Pourcentages reçus de l'API : « 33.522727 » s'écrit « 33,5 % ». */
export function useShares() {
  const { formatNumber, isRTL } = useI18n();
  return useMemo(
    () => (value: string) => {
      const text = formatNumber(Number(value) / 100, {
        style: 'percent',
        maximumFractionDigits: 1,
      });
      // Au milieu d'une phrase arabe, le signe % changerait de côté
      return isRTL ? `\u2068${text}\u2069` : text;
    },
    [formatNumber, isRTL]
  );
}
