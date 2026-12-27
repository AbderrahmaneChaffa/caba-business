import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { isLocale, useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { emailField } from './schemas';

export function Login() {
  const { t, setLocale } = useI18n();
  const { login } = useAuth();
  usePageTitle('login.title');

  const schema = z.object({
    email: emailField(t),
    password: z.string().min(1, t('validation.required')),
    remember: z.boolean(),
  });
  const { register, submit, formError, setFormError, formState } = useApiForm(schema, {
    email: '',
    password: '',
    remember: false,
  });

  // La redirection vers la page demandée est faite par GuestOnly dès que la session est ouverte
  const onSubmit = submit(async (values) => {
    const result = await login(values);
    if (result === 'two-factor') setFormError(t('login.twoFactor'));
    else if (isLocale(result.locale)) setLocale(result.locale);
  });

  return (
    <>
      <AuthHeading title={t('login.title')}>{t('login.subtitle')}</AuthHeading>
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
            <input type="checkbox" className="h-4 w-4 accent-teal-600" {...register('remember')} />
            {t('login.remember')}
          </label>
          <Link to="/forgot-password" className={LINK_CLASS}>
            {t('login.forgot')}
          </Link>
        </div>
        <Button type="submit" size="lg" fullWidth loading={formState.isSubmitting}>
          {t('login.submit')}
        </Button>
      </form>
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">
        {t('login.noAccount')}{' '}
        <Link to="/register" className={LINK_CLASS}>
          {t('register.title')}
        </Link>
      </p>
    </>
  );
}
