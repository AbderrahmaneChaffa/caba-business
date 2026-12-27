import { useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { authApi, toApiFailure } from '../../services/api';
import { useAuth } from '../../services/auth/AuthContext';
import { Alert } from '../../shared/components/Alert';
import { Button } from '../../shared/components/Button';
import { DetailSection } from '../../shared/components/Details';
import { Field } from '../../shared/components/Field';
import { Modal } from '../../shared/components/Modal';
import { useApiForm } from '../../shared/hooks/useApiForm';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { TwoFactorSetup } from '../auth/TwoFactorSetup';

/** Proposée à tous les comptes, exigée pour administrer la plateforme. */
export function TwoFactorSection() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const enabled = user?.two_factor_enabled ?? false;

  return (
    <DetailSection
      id="profile-two-factor"
      title={t('twoFactor.title')}
      actions={
        <span className={enabled ? 'badge-success' : 'badge-secondary'}>
          {t(enabled ? 'twoFactor.on' : 'twoFactor.off')}
        </span>
      }
    >
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t('twoFactor.text')}</p>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t(enabled ? 'twoFactor.disable' : 'twoFactor.start')}
      </Button>
      {open && !enabled && (
        <Modal title={t('twoFactor.title')} onClose={() => setOpen(false)}>
          <TwoFactorSetup />
        </Modal>
      )}
      {open && enabled && <DisableModal onClose={() => setOpen(false)} />}
    </DetailSection>
  );
}

function DisableModal({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const { register, submit, setError, formError, formState } = useApiForm(
    z.object({ code: z.string().trim().min(1, t('validation.required')) }),
    { code: '' }
  );
  const onSubmit = submit(async ({ code }) => {
    try {
      const user = await authApi.disableTwoFactor(code);
      onClose();
      setUser(user);
      toast.success(t('twoFactor.disabled'));
    } catch (error) {
      if (toApiFailure(error).code !== 'INVALID_CODE') throw error;
      setError('code', { message: t('error.invalidCode') }, { shouldFocus: true });
    }
  });

  return (
    <Modal title={t('twoFactor.disable')} onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field
          label={t('login.codeTitle')}
          hint={t('twoFactor.disableHint')}
          dir="ltr"
          autoComplete="one-time-code"
          maxLength={20}
          error={formState.errors.code?.message}
          {...register('code')}
        />
        <Button type="submit" variant="destructive" fullWidth loading={formState.isSubmitting}>
          {t('twoFactor.disable')}
        </Button>
      </form>
    </Modal>
  );
}
