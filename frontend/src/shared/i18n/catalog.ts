import type { MessageId } from './messages/fr';

export type Locale = 'fr' | 'ar' | 'en';
type Messages = Record<MessageId, string>;

export const LOCALES: { code: Locale; name: string }[] = [
  { code: 'fr', name: 'Français' },
  { code: 'ar', name: 'العربية' },
  { code: 'en', name: 'English' },
];
const STORAGE_KEY = 'locale';

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some(({ code }) => code === value);
}

export function storedLocale(): Locale {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isLocale(stored) ? stored : 'fr';
}

export const storeLocale = (locale: Locale) => localStorage.setItem(STORAGE_KEY, locale);

const FILES: Record<Locale, () => Promise<{ default: Messages }>> = {
  fr: () => import('virtual:messages/fr'),
  ar: () => import('virtual:messages/ar'),
  en: () => import('virtual:messages/en'),
};
const loaded: Partial<Record<Locale, Messages>> = {};

/** Textes d'une langue. Seule celle qui s'affiche est téléchargée : elle doit l'être avant le premier rendu. */
export async function loadMessages(locale: Locale) {
  loaded[locale] ??= (await FILES[locale]()).default;
}

export const isLoaded = (locale: Locale) => locale in loaded;

/** Ceux de cette langue, ou de celle qui est déjà là. */
export function messagesOf(locale: Locale): Messages {
  const messages = loaded[locale] ?? Object.values(loaded)[0];
  if (!messages) throw new Error('Aucune langue chargée : appeler loadMessages() avant le rendu');
  return messages;
}

/** Un nom reçu de l'API a-t-il sa traduction ? Chaque langue a les mêmes clés. */
export const isMessage = (id: string): id is MessageId => id in messagesOf('fr');
