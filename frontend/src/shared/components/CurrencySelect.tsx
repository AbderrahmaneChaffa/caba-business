import { forwardRef } from 'react';
import { useAll } from '../hooks/useCatalog';
import { useOptionBuilders } from '../hooks/useOptionBuilders';
import { useI18n } from '../i18n/I18nProvider';
import { ComboboxField } from './SelectField';
import type { ControlHandle, ControlProps } from './ui/useControl';

type CurrencySelectProps = ControlProps & {
  label?: string;
  error?: string | undefined;
  hint?: string | undefined;
  className?: string;
  /** Sans le dinar : devises étrangères seulement. */
  foreignOnly?: boolean;
  /** Devise déjà choisie, gardée dans la liste même si elle est archivée. */
  current?: string | null | undefined;
  /** Texte du choix vide. Null : une devise est toujours choisie. */
  empty?: string | null;
};

/** Devise, avec son drapeau. */
export const CurrencySelect = forwardRef<ControlHandle, CurrencySelectProps>(
  function CurrencySelect({ foreignOnly = false, current, empty, ...props }, ref) {
    const { t } = useI18n();
    const option = useOptionBuilders();
    const currencies = useAll('currencies');
    return (
      <ComboboxField
        ref={ref}
        label={t('common.currency')}
        source={currencies}
        options={[
          ...(empty === null ? [] : [{ value: '', label: empty ?? t('common.choose') }]),
          ...(currencies.data ?? [])
            .filter(({ id, is_active }) => is_active || id === current)
            .filter(({ is_base }) => !foreignOnly || !is_base)
            .map(option.currency),
        ]}
        {...props}
      />
    );
  }
);
