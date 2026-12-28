import toast from 'react-hot-toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { matchPasswords, newPasswordFields } from './schemas';
import { useAccountPages } from './useAccountPages';

export function ResetPassword() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const pages = useAccountPages();
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const email = params.get('email') ?? '';
  usePageTitle('reset.title');

  const schema = z.object(newPasswordFields(t)).superRefine(matchPasswords(t));
  const { register, submit, formError, formState } = useApiForm(schema, {
    password: '',
    password_confirmation: '',
  });
  const onSubmit = submit(async (values) => {
    await authApi.resetPassword({ token, email, ...values });
    toast.success(t('reset.done'));
    navigate(pages.login, { replace: true });
  });

  return (
    <>
      <AuthHeading title={t('reset.title')}>{t('reset.subtitle')}</AuthHeading>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        {/* Permet au gestionnaire de mots de passe d'associer le nouveau mot de passe au compte */}
        <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
        <Field
          label={t('profile.newPassword')}
          type="password"
          dir="ltr"
          hint={t('auth.passwordHint')}
          autoComplete="new-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <Field
          label={t('auth.passwordConfirmation')}
          type="password"
          dir="ltr"
          autoComplete="new-password"
          error={formState.errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />
        <Button
          type="submit"
          variant={pages.button}
          size="lg"
          fullWidth
          loading={formState.isSubmitting}
        >
          {t('reset.submit')}
        </Button>
      </form>
      <p className="mt-8 text-sm">
        <Link to={pages.forgot} className={LINK_CLASS}>
          {t('login.forgot')}
        </Link>
      </p>
    </>
  );
}
