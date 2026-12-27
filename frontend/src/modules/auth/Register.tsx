import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { emailField, matchPasswords, nameField, newPasswordFields } from './schemas';

export function Register() {
  const { t, locale } = useI18n();
  const { register: createAccount } = useAuth();
  usePageTitle('register.title');

  const schema = z
    .object({
      name: nameField(t),
      workspace_name: z.string().trim().max(255, t('validation.max')),
      email: emailField(t),
      ...newPasswordFields(t),
    })
    .superRefine(matchPasswords(t));
  const { register, submit, formError, formState } = useApiForm(schema, {
    name: '',
    workspace_name: '',
    email: '',
    password: '',
    password_confirmation: '',
  });
  const { errors } = formState;

  // Une fois la session ouverte, les gardes de routes mènent à la confirmation de l'adresse
  const onSubmit = submit(async ({ workspace_name, ...values }) => {
    const { emailQueued } = await createAccount({
      ...values,
      ...(workspace_name && { workspace_name }),
      locale,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    if (!emailQueued) toast.error(t('register.emailNotSent'), { duration: 8000 });
  });

  return (
    <>
      <AuthHeading title={t('register.title')}>{t('register.subtitle')}</AuthHeading>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('auth.name')}
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
        <Field
          label={t('auth.workspaceName')}
          hint={t('auth.workspaceNameHint')}
          autoComplete="organization"
          error={errors.workspace_name?.message}
          {...register('workspace_name')}
        />
        <Field
          label={t('auth.email')}
          type="email"
          dir="ltr"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label={t('auth.password')}
          type="password"
          dir="ltr"
          hint={t('auth.passwordHint')}
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Field
          label={t('auth.passwordConfirmation')}
          type="password"
          dir="ltr"
          autoComplete="new-password"
          error={errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />
        <Button type="submit" size="lg" fullWidth loading={formState.isSubmitting}>
          {t('register.submit')}
        </Button>
      </form>
      <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">
        {t('register.hasAccount')}{' '}
        <Link to="/login" className={LINK_CLASS}>
          {t('login.submit')}
        </Link>
      </p>
    </>
  );
}
