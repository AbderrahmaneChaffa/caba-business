import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createIntl, createIntlCache } from '@formatjs/intl';
import {
  isLoaded,
  loadMessages,
  messagesOf,
  storedLocale,
  storeLocale,
  type Locale,
} from './catalog';
import type { MessageId } from './messages/fr';

// Variantes algériennes : chiffres latins et format de date local, y compris en arabe
const FORMAT_LOCALES: Record<Locale, string> = { fr: 'fr-DZ', ar: 'ar-DZ-u-nu-latn', en: 'en-GB' };
/** Au pair, comme l'API : l'écran et un PDF affichent le même centime. */
const ROUNDING: Intl.NumberFormatOptions = { roundingMode: 'halfEven' };

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  isRTL: boolean;
  t: (id: MessageId, values?: Record<string, string | number>) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatMoney: (value: number, currency?: string) => string;
  formatDate: (value: string, options?: Intl.DateTimeFormatOptions) => string;
}

/**
 * Dans une phrase arabe, un code, un nom ou un montant en caractères latins se lit de gauche à droite. Chacun
 * est isolé : sans cela, deux valeurs voisines (« EXP-0002، 100 ») se mélangeraient à l'écran.
 */
const isolated = (values: Record<string, string | number>) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      typeof value === 'string' && value ? `\u2068${value}\u2069` : value,
    ])
  );

const I18nContext = createContext<I18nContextType | null>(null);
const cache = createIntlCache();

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, showLocale] = useState(storedLocale);
  const isRTL = locale === 'ar';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    storeLocale(locale);
  }, [locale, isRTL]);

  const setLocale = useCallback((next: Locale) => {
    if (isLoaded(next)) showLocale(next);
    // Hors connexion, la langue actuelle reste
    else loadMessages(next).then(() => showLocale(next), console.error);
  }, []);

  const intl = useMemo(
    () => createIntl({ locale: FORMAT_LOCALES[locale], messages: messagesOf(locale) }, cache),
    [locale]
  );
  const t = useCallback<I18nContextType['t']>(
    (id, values) => intl.formatMessage({ id }, isRTL && values ? isolated(values) : values),
    [intl, isRTL]
  );

  const value = useMemo<I18nContextType>(() => {
    const formatLocale = FORMAT_LOCALES[locale];
    return {
      locale,
      setLocale,
      isRTL,
      t,
      formatNumber: (n, options) =>
        new Intl.NumberFormat(formatLocale, { ...ROUNDING, ...options }).format(n),
      formatMoney: (n, currency = 'DZD') =>
        `${new Intl.NumberFormat(formatLocale, { ...ROUNDING, maximumFractionDigits: 0 }).format(n)} ${currency === 'DZD' ? t('common.dzd') : currency}`,
      formatDate: (date, options = { dateStyle: 'long' }) =>
        new Intl.DateTimeFormat(formatLocale, { hourCycle: 'h23', ...options }).format(
          new Date(date)
        ),
    };
  }, [locale, setLocale, isRTL, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within an I18nProvider');
  return context;
}

/** Texte qui suit la langue courante, pour un contenu affiché hors du composant (notification). */
export function Message({ id }: { id: MessageId }) {
  return <>{useI18n().t(id)}</>;
}
