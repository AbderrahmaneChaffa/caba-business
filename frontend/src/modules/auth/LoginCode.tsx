import { useState } from 'react';
import { z } from 'zod';
import { toApiFailure } from '../../services/api';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { Field } from '../../shared/components/Field';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { AuthHeading, LINK_CLASS } from './AuthHeading';

interface LoginCodeProps {
  onCode: (code: string) => Promise<void>;
  onBack: () => void;
}

/** Second temps de la connexion : code de l'application, ou code de secours. */
export function LoginCode({ onCode, onBack }: LoginCodeProps) {
  const { t } = useI18n();
  const [recovery, setRecovery] = useState(false);
  const { register, submit, setError, reset, formError, formState } = useApiForm(
    z.object({ code: z.string().trim().min(1, t('validation.required')) }),
    { code: '' }
  );
  const onSubmit = submit(async ({ code }) => {
    try {
      await onCode(code);
    } catch (error) {
      if (toApiFailure(error).code !== 'INVALID_CODE') throw error;
      setError('code', { message: t('error.invalidCode') }, { shouldFocus: true });
    }
  });

  return (
    <>
      <AuthHeading title={t('login.codeTitle')}>
        {t(recovery ? 'login.recoveryText' : 'login.codeText')}
      </AuthHeading>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          key={String(recovery)}
          label={t(recovery ? 'login.recoveryCode' : 'login.code')}
          dir="ltr"
          autoFocus
          inputMode={recovery ? 'text' : 'numeric'}
          autoComplete={recovery ? 'off' : 'one-time-code'}
          maxLength={20}
          error={formState.errors.code?.message}
          {...register('code')}
        />
        <Button type="submit" size="lg" fullWidth loading={formState.isSubmitting}>
          {t('login.submit')}
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
        <button
          type="button"
          className={`${LINK_CLASS} py-2`}
          onClick={() => {
            reset();
            setRecovery(!recovery);
          }}
        >
          {t(recovery ? 'login.useApp' : 'login.useRecovery')}
        </button>
        <button type="button" className={`${LINK_CLASS} py-2`} onClick={onBack}>
          {t('login.back')}
        </button>
      </div>
    </>
  );
}
