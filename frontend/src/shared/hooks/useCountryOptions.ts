import { useMemo } from 'react';
import type { Option } from '../components/ui/options';
import { FREQUENT_COUNTRIES } from '../constants/countries';
import { useI18n } from '../i18n/I18nProvider';
import { useOptionBuilders } from './useOptionBuilders';
import { useReferenceNames } from './useReferenceNames';

/** Pays d'achat habituels en premier, puis tous les autres. */
export function useCountryOptions(): Option[] {
  const { t } = useI18n();
  const names = useReferenceNames();
  const option = useOptionBuilders();
  return useMemo(
    () => [
      ...FREQUENT_COUNTRIES.map((code) => option.country(code, t('country.frequent'))),
      ...names.countries
        .filter(({ code }) => !FREQUENT_COUNTRIES.includes(code))
        .map(({ code }) => option.country(code, t('country.others'))),
    ],
    [t, names, option]
  );
}
