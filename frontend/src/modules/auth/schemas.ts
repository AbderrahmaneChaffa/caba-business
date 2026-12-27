import { z } from 'zod';
import type { MessageId } from '../../shared/i18n/messages/fr';

type Translate = (id: MessageId) => string;

/** Mêmes règles que l'API, qui reste seule juge. */
export const emailField = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, t('validation.required'))
    .max(255, t('validation.max'))
    .email(t('validation.email'));

export const nameField = (t: Translate) =>
  z.string().trim().min(2, t('validation.nameMin')).max(255, t('validation.max'));

export const newPasswordFields = (t: Translate) => ({
  password: z.string().min(8, t('validation.passwordMin')),
  password_confirmation: z.string().min(1, t('validation.required')),
});

/** À passer à `superRefine` d'un schéma contenant `newPasswordFields`. */
export const matchPasswords =
  (t: Translate) =>
  (values: { password: string; password_confirmation: string }, context: z.RefinementCtx) => {
    if (values.password !== values.password_confirmation) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password_confirmation'],
        message: t('validation.passwordMatch'),
      });
    }
  };
