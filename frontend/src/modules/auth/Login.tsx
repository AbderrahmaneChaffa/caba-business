import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import type { LoginPayload } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { isLocale } from '../../shared/i18n/catalog';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { LoginCode } from './LoginCode';
import { emailField } from './schemas';
import { useAccountPages } from './useAccountPages';

export function Login() {
  const { t, setLocale } = useI18n();
  const { login } = useAuth();
  const pages = useAccountPages();
  // Page demandée avant la connexion : elle suit aussi la personne qui crée un compte à la place
  const { state } = useLocation();
  /** Identifiants acceptés, gardés en mémoire le temps de saisir le code. */
  const [pending, setPending] = useState<LoginPayload | null>(null);
  usePageTitle('login.title');

  const schema = z.object({
    email: emailField(t),
    password: z.string().min(1, t('validation.required')),
    remember: z.boolean(),
  });
  const { register, submit, formError, formState } = useApiForm(schema, {
    email: '',
    password: '',
    remember: false,
  });

  // La redirection vers la page demandée est faite par GuestOnly dès que la session est ouverte
  const signIn = async (payload: LoginPayload) => {
    const result = await login(payload);
    if (result === 'two-factor') setPending(payload);
    else if (isLocale(result.locale)) setLocale(result.locale);
  };
  const onSubmit = submit(signIn);

  if (pending)
    return (
      <LoginCode onCode={(code) => signIn({ ...pending, code })} onBack={() => setPending(null)} />
    );

  return (
    <>
      <AuthHeading title={t('login.title')}>
        {t(pages.isMarket ? 'account.signInHint' : 'login.subtitle')}
      </AuthHeading>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('auth.email')}
          type="email"
          dir="ltr"
          autoComplete="email"
          error={formState.errors.email?.message}
          {...register('email')}
        />
        <Field
          label={t('auth.password')}
          type="password"
          dir="ltr"
          autoComplete="current-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2.5 py-1">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-600 in-market:accent-market-700"
              {...register('remember')}
            />
            {t('login.remember')}
          </label>
          <Link to={pages.forgot} className={LINK_CLASS}>
            {t('login.forgot')}
          </Link>
        </div>
        <Button
          type="submit"
          variant={pages.button}
          size="lg"
          fullWidth
          loading={formState.isSubmitting}
        >
          {t('login.submit')}
        </Button>
      </form>
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">
        {t('login.noAccount')}{' '}
        <Link to={pages.register} state={state} className={LINK_CLASS}>
          {t('register.title')}
        </Link>
      </p>
    </>
  );
}
