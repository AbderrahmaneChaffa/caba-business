import { forwardRef } from 'react';
import { useCountryOptions } from '../hooks/useCountryOptions';
import { useI18n } from '../i18n/I18nProvider';
import type { FieldInfo } from './FieldShell';
import { ComboboxField } from './SelectField';
import type { ControlHandle, ControlProps } from './ui/useControl';

export const CountrySelect = forwardRef<
  ControlHandle,
  ControlProps & FieldInfo & { className?: string }
>(function CountrySelect(props, ref) {
  const { t } = useI18n();
  const countries = useCountryOptions();
  return (
    <ComboboxField
      ref={ref}
      options={[{ value: '', label: t('common.notSpecified') }, ...countries]}
      {...props}
    />
  );
});
