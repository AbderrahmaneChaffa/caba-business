import { forwardRef, type SelectHTMLAttributes } from 'react';
import { FREQUENT_COUNTRIES } from '../constants/countries';
import { useReferenceNames } from '../hooks/useReferenceNames';
import { useI18n } from '../i18n/I18nProvider';
import type { FieldInfo } from './FieldShell';
import { SelectField } from './SelectField';

/** Pays d'achat habituels en premier, puis tous les autres. */
export function CountryOptions() {
  const { t } = useI18n();
  const names = useReferenceNames();
  return (
    <>
      <optgroup label={t('country.frequent')}>
        {FREQUENT_COUNTRIES.map((code) => (
          <option key={code} value={code}>
            {names.country(code)}
          </option>
        ))}
      </optgroup>
      <optgroup label={t('country.others')}>
        {names.countries
          .filter(({ code }) => !FREQUENT_COUNTRIES.includes(code))
          .map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
      </optgroup>
    </>
  );
}

export const CountrySelect = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & FieldInfo
>(function CountrySelect(props, ref) {
  const { t } = useI18n();
  return (
    <SelectField ref={ref} {...props}>
      <option value="">{t('common.notSpecified')}</option>
      <CountryOptions />
    </SelectField>
  );
});
