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
import { ar } from './messages/ar';
import { en } from './messages/en';
import { fr, type MessageId } from './messages/fr';

export type Locale = 'fr' | 'ar' | 'en';

export const LOCALES: { code: Locale; name: string }[] = [
  { code: 'fr', name: 'Français' },
  { code: 'ar', name: 'العربية' },
  { code: 'en', name: 'English' },
];

const MESSAGES = { fr, ar, en };
// Variantes algériennes : chiffres latins et format de date local, y compris en arabe
const FORMAT_LOCALES: Record<Locale, string> = { fr: 'fr-DZ', ar: 'ar-DZ-u-nu-latn', en: 'en-GB' };
const STORAGE_KEY = 'locale';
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

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some(({ code }) => code === value);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isLocale(stored) ? stored : 'fr';
  });
  const isRTL = locale === 'ar';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    localStorage.setItem(STORAGE_KEY, locale);
  }, [locale, isRTL]);

  const intl = useMemo(
    () => createIntl({ locale: FORMAT_LOCALES[locale], messages: MESSAGES[locale] }, cache),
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
  }, [locale, isRTL, t]);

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
