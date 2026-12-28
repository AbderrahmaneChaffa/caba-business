import { z } from 'zod';
import type { useI18n } from '../i18n/I18nProvider';
import { isNegative, isZero, parseDecimal, subtract } from './decimal';

type Translate = ReturnType<typeof useI18n>['t'];

/** Règles des champs texte. L'API applique les siennes ; celles-ci évitent un aller-retour. */
export const requiredText = (t: Translate, max = 191) =>
  z.string().trim().min(1, t('validation.required')).max(max, t('validation.max'));

export const optionalText = (t: Translate, max = 191) =>
  z.string().trim().max(max, t('validation.max'));

export const optionalEmail = (t: Translate) =>
  z.union([z.literal(''), z.string().trim().email(t('validation.email'))]);

/** L'API reconnaît un numéro algérien ou international ; ici, seulement un numéro entier. */
export const phoneNumber = (t: Translate) =>
  requiredText(t, 30).refine(
    (phone) => /^[\d +().-]+$/.test(phone) && phone.replace(/\D/g, '').length >= 9,
    t('checkout.phoneWrong')
  );

/** Nombre strictement positif, saisi avec une virgule ou un point. */
export const positiveNumber = (t: Translate, decimals = 6) =>
  z.string().superRefine((value, context) => {
    const fail = (message: string) => context.addIssue({ code: 'custom', message });
    if (!value.trim()) return fail(t('validation.required'));
    const number = parseDecimal(value);
    if (number === null) return fail(t('validation.number'));
    if (isZero(number)) return fail(t('validation.positive'));
    if ((number.split('.')[1] ?? '').length > decimals)
      return fail(t('validation.decimals', { decimals }));
  });

/** Nombre positif ou nul, facultatif. */
export const optionalNumber = (t: Translate) =>
  z
    .string()
    .refine((value) => !value.trim() || parseDecimal(value) !== null, t('validation.number'));

/** Pourcentage de 0 à 100, facultatif. */
export const isPercent = (value: string) => {
  const number = parseDecimal(value);
  return number !== null && !isNegative(subtract('100', number));
};

export const decimalOrNull = (value: string) => (value.trim() ? parseDecimal(value) : null);
export const textOrNull = (value: string) => value.trim() || null;

/** Date du jour (AAAA-MM-JJ) dans le fuseau de l'entreprise, comme côté serveur. */
export const todayIn = (timeZone: string | undefined) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timeZone ?? 'Africa/Algiers' }).format(new Date());
