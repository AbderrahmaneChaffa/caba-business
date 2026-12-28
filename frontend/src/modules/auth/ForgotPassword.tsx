import { useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { usePageTitle } from '../../shared/hooks/usePageTitle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';
import { emailField } from './schemas';
import { useAccountPages } from './useAccountPages';

export function ForgotPassword() {
  const { t } = useI18n();
  const pages = useAccountPages();
  const [sentTo, setSentTo] = useState<string | null>(null);
  usePageTitle('forgot.title');

  const { register, submit, formError, formState } = useApiForm(
    z.object({ email: emailField(t) }),
    { email: '' }
  );
  const onSubmit = submit(async ({ email }) => {
    await authApi.forgotPassword(email);
    setSentTo(email);
  });

  return (
    <>
      {sentTo ? (
        <div role="status">
          <AuthHeading title={t('forgot.sentTitle')}>
            {t('forgot.sentText', { email: sentTo })}
          </AuthHeading>
        </div>
      ) : (
        <>
          <AuthHeading title={t('forgot.title')}>{t('forgot.subtitle')}</AuthHeading>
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
            <Button
              type="submit"
              variant={pages.button}
              size="lg"
              fullWidth
              loading={formState.isSubmitting}
            >
              {t('forgot.submit')}
            </Button>
          </form>
        </>
      )}
      <p className="mt-8 text-sm">
        <Link to={pages.login} className={LINK_CLASS}>
          {t('forgot.back')}
        </Link>
      </p>
    </>
  );
}
