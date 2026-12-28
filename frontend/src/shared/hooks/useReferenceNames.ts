import { useMemo } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { fr, type MessageId } from '../i18n/messages/fr';
import { COUNTRY_CODES } from '../constants/countries';
import type { Currency, ExpenseCategory, PaymentMethod, Product, Unit } from '../types';

const isMessage = (id: string): id is MessageId => id in fr;

/**
 * Noms des références communes dans la langue de l'interface. Celles ajoutées par un espace
 * gardent le nom qu'il leur a donné.
 */
export function useReferenceNames() {
  const { t, locale } = useI18n();
  return useMemo(() => {
    const currencies = new Intl.DisplayNames(locale, { type: 'currency' });
    const regions = new Intl.DisplayNames(locale, { type: 'region' });
    const translated = (id: string, fallback: string) => (isMessage(id) ? t(id) : fallback);
    const country = (code: string) => regions.of(code) ?? code;

    return {
      currency: (item: Currency) => (item.is_shared && currencies.of(item.code)) || item.name,
      unit: (item: Pick<Unit, 'name' | 'symbol' | 'is_shared'>) =>
        item.is_shared ? translated(`unit.${item.symbol}`, item.name) : item.name,
      expenseCategory: (item: Pick<ExpenseCategory, 'name' | 'slug' | 'is_shared'>) =>
        item.is_shared ? translated(`expenseCategory.${item.slug}`, item.name) : item.name,
      paymentMethod: (item: PaymentMethod) =>
        item.is_shared ? translated(`paymentMethod.${item.name}`, item.name) : item.name,
      product: (item: Pick<Product, 'name'> & Partial<Pick<Product, 'name_fr' | 'name_ar'>>) =>
        (locale === 'ar' && item.name_ar) || (locale === 'fr' && item.name_fr) || item.name,
      country,
      countries: COUNTRY_CODES.map((code) => ({ code, name: country(code) })).sort((a, b) =>
        a.name.localeCompare(b.name, locale)
      ),
    };
  }, [t, locale]);
}
