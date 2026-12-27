import { useAll } from '../hooks/useCatalog';
import { useReferenceNames } from '../hooks/useReferenceNames';
import { useI18n } from '../i18n/I18nProvider';

interface CurrencyOptionsProps {
  /** Sans le dinar : devises étrangères seulement. */
  foreignOnly?: boolean;
  /** Devise déjà choisie, gardée dans la liste même si elle est archivée. */
  current?: string | undefined;
  empty?: string;
}

/** Options d'une liste de devises. La liste qui les contient prend la clé `useAll(...).data`. */
export function CurrencyOptions({ foreignOnly = false, current, empty }: CurrencyOptionsProps) {
  const { t } = useI18n();
  const names = useReferenceNames();
  const currencies = useAll('currencies');
  return (
    <>
      <option value="">{empty ?? t('common.choose')}</option>
      {currencies.data
        ?.filter(({ id, is_active }) => is_active || id === current)
        .filter(({ is_base }) => !foreignOnly || !is_base)
        .map((currency) => (
          <option key={currency.id} value={currency.id}>
            {currency.code} · {names.currency(currency)}
          </option>
        ))}
    </>
  );
}
